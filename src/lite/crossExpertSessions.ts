/**
 * Octop Lite 增强：跨专家会话聚合（纯逻辑 + 数据 hook）。
 *
 * 官方侧栏按专家分组展示会话；Lite 额外提供跨专家混合的「最近会话」
 * 与 Ctrl+K 标题搜索，两者共用这里的聚合逻辑：并行拉取每个专家的
 * 会话列表，按置顶优先、最近活跃排序合并。
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { octopThreadsApi } from "../api/modules/octopThreads";
import type { OctopAgent } from "../context/AgentContext";
import { isAgentChatReady } from "../utils/agentError";
import { toSession, type Session } from "../pages/Chat/hooks/useSessions";
import { searchSessions } from "./searchMatch";

export interface CrossExpertSession {
  session: Session;
  agentId: string;
  agentName: string;
}

/** 置顶优先，其次最近活跃；与官方 sortSessions 语义一致。 */
export function mergeCrossExpertSessions(
  entries: CrossExpertSession[],
): CrossExpertSession[] {
  return [...entries].sort((a, b) => {
    if (a.session.pinned !== b.session.pinned) {
      return a.session.pinned ? -1 : 1;
    }
    const ta = a.session.updatedAt ? Date.parse(a.session.updatedAt) : 0;
    const tb = b.session.updatedAt ? Date.parse(b.session.updatedAt) : 0;
    if (tb !== ta) return tb - ta;
    return b.session.id.localeCompare(a.session.id);
  });
}

/** 标题搜索：拼音/模糊匹配 + 相关性排序（见 searchMatch）。 */
export function filterByTitle(
  entries: CrossExpertSession[],
  query: string,
): CrossExpertSession[] {
  return searchSessions(entries, query);
}

export interface StatusSummary {
  running: CrossExpertSession[];
  awaiting: CrossExpertSession[];
  unread: CrossExpertSession[];
  unreadTotal: number;
}

/** 运行状态汇总：运行中 / 待确认 / 未读（复用跨专家轮询数据）。 */
export function summarizeStatus(
  entries: CrossExpertSession[],
): StatusSummary {
  const running = entries.filter((e) => e.session.turnActive);
  const awaiting = entries.filter(
    (e) => !e.session.turnActive && e.session.awaitingUser,
  );
  const unread = entries.filter((e) => (e.session.unreadCount ?? 0) > 0);
  return {
    running,
    awaiting,
    unread,
    unreadTotal: unread.reduce(
      (sum, e) => sum + (e.session.unreadCount ?? 0),
      0,
    ),
  };
}

interface CacheEntry {
  at: number;
  data: CrossExpertSession[];
}
const cache = new Map<string, CacheEntry>();
/** 在途请求去重：StatusCenter 与 RecentSessionsSection 双实例共用一次拉取。 */
const inFlight = new Map<string, Promise<CrossExpertSession[]>>();
const CACHE_TTL_MS = 15_000;
/** 页面可见时轮询间隔：保证用过的旧会话及时按 last_active 升到前面。 */
const POLL_MS = 20_000;
const INVALIDATE_EVENT = "octop-lite:recent-sessions-invalidate";

/** 新建会话等关键事件后失效缓存，触发最近会话立即刷新。 */
export function invalidateCrossExpertSessions() {
  cache.clear();
  inFlight.clear();
  window.dispatchEvent(new Event(INVALIDATE_EVENT));
}

/**
 * 并行拉取所有可聊天专家的会话并合并。enabled 为 false 时不发请求
 * （搜索面板关闭时零开销）。结果短时缓存，避免侧栏与面板重复拉取。
 */
export function useCrossExpertSessions(
  agents: readonly OctopAgent[],
  options: { limitPerAgent: number; enabled: boolean },
): { entries: CrossExpertSession[]; loading: boolean } {
  const { limitPerAgent, enabled } = options;
  const readyAgents = useMemo(
    () => agents.filter((a) => isAgentChatReady(a.state)),
    [agents],
  );
  const agentKey = useMemo(
    () =>
      readyAgents
        .map((a) => a.agent_id)
        .sort()
        .join(","),
    [readyAgents],
  );
  const [entries, setEntries] = useState<CrossExpertSession[]>([]);
  const [loading, setLoading] = useState(false);
  const [tick, setTick] = useState(0);
  const requestRef = useRef(0);

  // 刷新机制：20s 轮询（仅页面可见）+ 窗口聚焦/切回可见 + 失效事件。
  // 此前只在挂载时拉一次，旧会话续聊后顺序永不更新（看似按创建时间排）。
  useEffect(() => {
    if (!enabled) return;
    const refresh = () => {
      if (document.visibilityState === "visible") setTick((v) => v + 1);
    };
    const timer = window.setInterval(refresh, POLL_MS);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener(INVALIDATE_EVENT, refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener(INVALIDATE_EVENT, refresh);
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !agentKey) return;
    const cacheKey = `${agentKey}|${limitPerAgent}`;
    const hit = cache.get(cacheKey);
    // 双实例（StatusCenter + RecentSessionsSection）共用缓存：任一实例刚
    // 拉取过，另一实例的轮询/聚焦刷新直接命中，不重复发请求。轮询间隔
    // 20s > TTL 15s，正常轮询仍会刷新到新数据。
    if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
      setEntries(hit.data);
      return;
    }
    const request = ++requestRef.current;
    setLoading(true);
    let pending = inFlight.get(cacheKey);
    if (!pending) {
      const nameById = new Map(readyAgents.map((a) => [a.agent_id, a.name]));
      pending = Promise.all(
        agentKey.split(",").map(async (agentId) => {
          try {
            const rows = await octopThreadsApi.list(agentId, limitPerAgent);
            return rows.map((row) => ({
              session: toSession(row),
              agentId,
              agentName: nameById.get(agentId) ?? agentId,
            }));
          } catch {
            return [] as CrossExpertSession[];
          }
        }),
      ).then((lists) => {
        const merged = mergeCrossExpertSessions(lists.flat());
        cache.set(cacheKey, { at: Date.now(), data: merged });
        inFlight.delete(cacheKey);
        return merged;
      });
      inFlight.set(cacheKey, pending);
    }
    void pending.then((merged) => {
      if (requestRef.current !== request) return;
      setEntries(merged);
      setLoading(false);
    });
    return () => {
      requestRef.current += 1;
    };
    // readyAgents 已由 agentKey 概括，避免 agents 数组引用变化重复拉取
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agentKey, limitPerAgent, enabled, tick]);

  return { entries, loading };
}
