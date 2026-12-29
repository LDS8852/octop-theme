/**
 * Octop Lite 增强：跨专家「最近会话」+ 分组/归档区。
 * 挂在聊天侧栏（经典 SessionList / 极简 MinimalAgentSessionNav）滚动区顶部，
 * 与专家列表一体滚动；运行状态中心已拆为 StatusCenter 常驻固定区。
 * 数据复用 crossExpertSessions 轮询，不新增请求。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import cx from "classnames";
import type { OctopAgent } from "../context/AgentContext";
import { octopThreadsApi } from "../api/modules/octopThreads";
import {
  invalidateCrossExpertSessions,
  useCrossExpertSessions,
  type CrossExpertSession,
} from "./crossExpertSessions";
import {
  RECENT_HEIGHT_KEY,
  clampRecentHeight,
  parseRecentHeight,
} from "./recentHeight";
import {
  deleteGroup,
  setSessionArchived,
  useSessionGroups,
  type SessionRef,
} from "./sessionGroups";
import { SessionLiteMenuButton } from "./SessionLiteMenu";
import type { SidebarMode } from "./sidebarMode";
import {
  LITE_SETTINGS_APPLIED_EVENT,
  notifyLiteSettingsChanged,
} from "./settingsSyncBus";
import styles from "./lite.module.less";

const OPEN_KEY = "octop-lite:recent-open";
const SHOW_COUNT = 50;
const SHOW_STEP = 50;
const SHOW_MAX = 200;

export function fmtTime(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const now = new Date();
  const hm = `${String(d.getHours()).padStart(2, "0")}:${String(
    d.getMinutes(),
  ).padStart(2, "0")}`;
  if (d.toDateString() === now.toDateString()) return hm;
  const yesterday = new Date(now.getTime() - 864e5);
  if (d.toDateString() === yesterday.toDateString()) return `昨天 ${hm}`;
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

interface Props {
  agents: OctopAgent[];
  activeId: string | null;
  onSelect: (sessionId: string, agentId: string) => void;
  /** 记录模式：填满侧栏滚动区、无拖拽手柄、强制展开 */
  mode?: SidebarMode;
}

function toRef(entry: CrossExpertSession): SessionRef {
  return {
    sessionId: entry.session.id,
    agentId: entry.agentId,
    agentName: entry.agentName,
    title: entry.session.name,
  };
}

export default function RecentSessionsSection({
  agents,
  activeId,
  onSelect,
  mode = "experts",
}: Props) {
  const recordsMode = mode === "records";
  const [open, setOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem(OPEN_KEY) !== "0";
    } catch {
      return true;
    }
  });
  const [groupsOpen, setGroupsOpen] = useState(true);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [showCount, setShowCount] = useState(SHOW_COUNT);
  const [agentFilter, setAgentFilter] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const groupsState = useSessionGroups();
  const { entries, loading } = useCrossExpertSessions(agents, {
    limitPerAgent: 50,
    enabled: agents.length >= 1,
  });
  const [height, setHeight] = useState<number | null>(() => {
    try {
      return parseRecentHeight(
        localStorage.getItem(RECENT_HEIGHT_KEY),
        window.innerHeight,
      );
    } catch {
      return null;
    }
  });
  const [dragging, setDragging] = useState(false);
  const sectionRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ startY: number; startHeight: number } | null>(
    null,
  );

  const persistHeight = useCallback((h: number | null) => {
    try {
      if (h == null) localStorage.removeItem(RECENT_HEIGHT_KEY);
      else localStorage.setItem(RECENT_HEIGHT_KEY, String(h));
    } catch {
      /* ignore */
    }
    notifyLiteSettingsChanged();
  }, []);

  // 服务端设置快照应用后重读高度
  useEffect(() => {
    const refresh = () => {
      try {
        setHeight(
          parseRecentHeight(
            localStorage.getItem(RECENT_HEIGHT_KEY),
            window.innerHeight,
          ),
        );
      } catch {
        /* ignore */
      }
    };
    window.addEventListener(LITE_SETTINGS_APPLIED_EVENT, refresh);
    return () =>
      window.removeEventListener(LITE_SETTINGS_APPLIED_EVENT, refresh);
  }, []);

  const onGripPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = sectionRef.current;
    if (!el) return;
    e.preventDefault();
    dragRef.current = { startY: e.clientY, startHeight: el.offsetHeight };
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onGripPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    setHeight(
      clampRecentHeight(
        drag.startHeight + (e.clientY - drag.startY),
        window.innerHeight,
      ),
    );
  };
  const onGripPointerEnd = () => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setDragging(false);
    setHeight((h) => {
      persistHeight(h);
      return h;
    });
  };
  const resetHeight = () => {
    setHeight(null);
    persistHeight(null);
  };
  const onGripKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const base = height ?? sectionRef.current?.offsetHeight ?? 440;
    const next = clampRecentHeight(
      base + (e.key === "ArrowDown" ? 16 : -16),
      window.innerHeight,
    );
    setHeight(next);
    persistHeight(next);
  };

  const visibleEntries = useMemo(
    () =>
      entries.filter(
        (e) => !groupsState.sessions[e.session.id]?.archived,
      ),
    [entries, groupsState],
  );
  const filteredEntries = useMemo(
    () =>
      agentFilter
        ? visibleEntries.filter((e) => e.agentId === agentFilter.id)
        : visibleEntries,
    [visibleEntries, agentFilter],
  );
  // 模式/筛选变化时回到首屏条数，避免旧的展开量带到新列表
  useEffect(() => {
    setShowCount(SHOW_COUNT);
  }, [mode, agentFilter]);
  const entryById = useMemo(
    () => new Map(entries.map((e) => [e.session.id, e])),
    [entries],
  );
  const archivedList = useMemo(
    () =>
      Object.entries(groupsState.sessions)
        .filter(([, meta]) => meta.archived)
        .map(([sessionId, meta]) => ({ sessionId, meta })),
    [groupsState],
  );

  if (agents.length === 0) return null;
  const effectiveOpen = recordsMode || open;

  const toggle = () => {
    setOpen((prev) => {
      try {
        localStorage.setItem(OPEN_KEY, prev ? "0" : "1");
      } catch {
        /* ignore */
      }
      return !prev;
    });
  };

  const togglePin = (entry: CrossExpertSession, pinned: boolean) => {
    void octopThreadsApi
      .patch(entry.agentId, entry.session.id, { pinned })
      .catch(() => {})
      .finally(() => invalidateCrossExpertSessions());
  };

  const renderRow = (entry: CrossExpertSession) => {
    const { session, agentId, agentName } = entry;
    return (
      <div
        key={`${agentId}:${session.id}`}
        role="button"
        tabIndex={0}
        className={cx(
          styles.recentRow,
          session.id === activeId && styles.active,
        )}
        onClick={() => onSelect(session.id, agentId)}
        onKeyDown={(e) => {
          if (e.key === "Enter") onSelect(session.id, agentId);
        }}
        title={`${agentName} · ${session.name}`}
      >
        <span className={styles.recentMain}>
          <span className={styles.recentTitleRow}>
            {session.pinned ? (
              <span className={styles.pinMark} aria-label="置顶">
                📌
              </span>
            ) : null}
            <span className={styles.recentTitle}>{session.name}</span>
            {session.turnActive ? (
              <span className={cx(styles.badge, styles.badgeRun)}>生成中</span>
            ) : session.awaitingUser ? (
              <span className={cx(styles.badge, styles.badgeWait)}>
                待确认
              </span>
            ) : null}
            {(session.unreadCount ?? 0) > 0 ? (
              <span className={styles.unreadDot} aria-label="未读" />
            ) : null}
          </span>
          <span className={styles.recentSubRow}>
            <button
              type="button"
              className={cx(styles.agentTag, styles.agentTagBtn)}
              title={`只看「${agentName}」的记录`}
              onClick={(e) => {
                e.stopPropagation();
                setAgentFilter({ id: agentId, name: agentName });
              }}
            >
              {agentName}
            </button>
            <span className={styles.recentMeta}>
              {fmtTime(session.updatedAt)}
            </span>
          </span>
        </span>
        <SessionLiteMenuButton
          sessionRef={toRef(entry)}
          pinned={Boolean(session.pinned)}
          onPin={(pinned) => togglePin(entry, pinned)}
        />
      </div>
    );
  };

  return (
    <>
      <div
        ref={sectionRef}
        className={cx(
          styles.recentSection,
          dragging && styles.recentDragging,
          recordsMode && styles.recentRecords,
        )}
        data-testid="lite-recent-sessions"
        style={
          !recordsMode && open && height != null
            ? { height, maxHeight: "none" }
            : undefined
        }
      >
        <button
          type="button"
          className={cx(styles.recentHead, !effectiveOpen && styles.closed)}
          onClick={toggle}
          aria-expanded={effectiveOpen}
        >
          🕘 {recordsMode ? "会话记录" : "最近会话"}
          <span className={styles.chev}>▾</span>
        </button>
        {effectiveOpen && agentFilter ? (
          <div className={styles.filterChipRow}>
            <span className={styles.filterChip}>
              只看「{agentFilter.name}」
              <button
                type="button"
                className={styles.filterChipClear}
                aria-label="清除专家筛选"
                title="清除筛选，显示全部专家记录"
                onClick={() => setAgentFilter(null)}
              >
                ✕
              </button>
            </span>
          </div>
        ) : null}
        {effectiveOpen ? (
          <div className={styles.recentList}>
            {loading && entries.length === 0 ? (
              <div className={styles.recentEmpty}>加载中…</div>
            ) : filteredEntries.length === 0 ? (
              <div className={styles.recentEmpty}>
                {agentFilter ? "该专家暂无记录" : "暂无会话"}
              </div>
            ) : (
              <>
                {filteredEntries.slice(0, showCount).map(renderRow)}
                {filteredEntries.length > showCount &&
                showCount < SHOW_MAX ? (
                  <button
                    type="button"
                    className={styles.loadMoreBtn}
                    onClick={() =>
                      setShowCount((c) => Math.min(c + SHOW_STEP, SHOW_MAX))
                    }
                  >
                    加载更多（已显示 {Math.min(showCount, filteredEntries.length)}
                    /{filteredEntries.length}）
                  </button>
                ) : null}
              </>
            )}
          </div>
        ) : null}
        {!recordsMode && open ? (
          <div
            className={styles.recentGrip}
            role="separator"
            aria-orientation="horizontal"
            aria-label="拖拽调整最近会话高度（双击恢复默认）"
            title="拖拽调整高度，双击恢复默认"
            tabIndex={0}
            onPointerDown={onGripPointerDown}
            onPointerMove={onGripPointerMove}
            onPointerUp={onGripPointerEnd}
            onPointerCancel={onGripPointerEnd}
            onDoubleClick={resetHeight}
            onKeyDown={onGripKeyDown}
          />
        ) : null}
      </div>

      {groupsState.groups.length > 0 ? (
        <div className={styles.groupSection} data-testid="lite-groups">
          <button
            type="button"
            className={cx(styles.recentHead, !groupsOpen && styles.closed)}
            onClick={() => setGroupsOpen((v) => !v)}
            aria-expanded={groupsOpen}
          >
            🗂 会话分组
            <span className={styles.chev}>▾</span>
          </button>
          {groupsOpen
            ? groupsState.groups.map((group) => {
                const members = Object.entries(groupsState.sessions)
                  .filter(
                    ([, meta]) =>
                      meta.groupId === group.id && !meta.archived,
                  )
                  .map(([sessionId, meta]) => ({ sessionId, meta }));
                return (
                  <div key={group.id} className={styles.groupBlock}>
                    <div className={styles.groupHead}>
                      <span
                        className={styles.groupDot}
                        style={{ background: group.color }}
                      />
                      <span className={styles.groupName}>{group.name}</span>
                      <span className={styles.recentMeta}>
                        {members.length}
                      </span>
                      <button
                        type="button"
                        className={styles.groupDelete}
                        aria-label={`删除分组 ${group.name}`}
                        title="删除分组（会话保留）"
                        onClick={() => deleteGroup(group.id)}
                      >
                        ✕
                      </button>
                    </div>
                    {members.length === 0 ? (
                      <div className={styles.recentEmpty}>
                        空分组，从会话 … 菜单移入
                      </div>
                    ) : (
                      members.map(({ sessionId, meta }) => {
                        const entry = entryById.get(sessionId);
                        if (entry) return renderRow(entry);
                        return (
                          <div
                            key={sessionId}
                            role="button"
                            tabIndex={0}
                            className={styles.recentRow}
                            onClick={() =>
                              meta.agentId && onSelect(sessionId, meta.agentId)
                            }
                          >
                            <span className={styles.recentMain}>
                              <span className={styles.recentTitle}>
                                {meta.title || sessionId}
                              </span>
                              <span className={styles.recentSubRow}>
                                <span className={styles.agentTag}>
                                  {meta.agentName}
                                </span>
                              </span>
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>
                );
              })
            : null}
        </div>
      ) : null}

      {archivedList.length > 0 ? (
        <div className={styles.groupSection} data-testid="lite-archive">
          <button
            type="button"
            className={cx(styles.recentHead, !archiveOpen && styles.closed)}
            onClick={() => setArchiveOpen((v) => !v)}
            aria-expanded={archiveOpen}
          >
            🗄 已归档（{archivedList.length}）
            <span className={styles.chev}>▾</span>
          </button>
          {archiveOpen
            ? archivedList.map(({ sessionId, meta }) => (
                <div key={sessionId} className={styles.recentRow}>
                  <span
                    className={styles.recentMain}
                    role="button"
                    tabIndex={0}
                    onClick={() =>
                      meta.agentId && onSelect(sessionId, meta.agentId)
                    }
                  >
                    <span className={styles.recentTitle}>
                      {meta.title || sessionId}
                    </span>
                    <span className={styles.recentSubRow}>
                      <span className={styles.agentTag}>{meta.agentName}</span>
                    </span>
                  </span>
                  <button
                    type="button"
                    className={styles.restoreBtn}
                    onClick={() =>
                      setSessionArchived(
                        {
                          sessionId,
                          agentId: meta.agentId,
                          agentName: meta.agentName,
                          title: meta.title,
                        },
                        false,
                      )
                    }
                  >
                    恢复
                  </button>
                </div>
              ))
            : null}
        </div>
      ) : null}
    </>
  );
}
