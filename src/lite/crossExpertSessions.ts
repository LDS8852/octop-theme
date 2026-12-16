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

/** 标题搜索：匹配会话标题或专家名（正文索引为后续版本预留）。 */
export function filterByTitle(
  entries: CrossExpertSession[],
  query: string,
): CrossExpertSession[] {
  const q = query.trim().toLowerCase();
  if (!q) return entries;
  return entries.filter(
    (e) =>
      e.session.name.toLowerCase().includes(q) ||
      e.agentName.toLowerCase().includes(q),
  );
}

interface CacheEntry {
  at: number;
  data: CrossExpertSession[];
}
const cache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 20_000;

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
  const requestRef = useRef(0);

  useEffect(() => {
    if (!enabled || !agentKey) return;
    const cacheKey = `${agentKey}|${limitPerAgent}`;
    const hit = cache.get(cacheKey);
    if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
      setEntries(hit.data);
      return;
    }
    const request = ++requestRef.current;
    setLoading(true);
    const nameById = new Map(readyAgents.map((a) => [a.agent_id, a.name]));
    void Promise.all(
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
      if (requestRef.current !== request) return;
      const merged = mergeCrossExpertSessions(lists.flat());
      cache.set(cacheKey, { at: Date.now(), data: merged });
      setEntries(merged);
      setLoading(false);
    });
    return () => {
      requestRef.current += 1;
    };
    // readyAgents 已由 agentKey 概括，避免 agents 数组引用变化重复拉取
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agentKey, limitPerAgent, enabled]);

  return { entries, loading };
}
