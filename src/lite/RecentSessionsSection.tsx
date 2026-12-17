/**
 * Octop Lite 增强：运行状态中心 + 跨专家「最近会话」+ 分组/归档区。
 * 挂在聊天侧栏（经典 SessionList / 极简 MinimalAgentSessionNav）顶部，
 * 数据复用 crossExpertSessions 轮询，不新增请求。
 */
import { useCallback, useMemo, useRef, useState } from "react";
import cx from "classnames";
import type { OctopAgent } from "../context/AgentContext";
import { octopThreadsApi } from "../api/modules/octopThreads";
import {
  invalidateCrossExpertSessions,
  summarizeStatus,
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
import styles from "./lite.module.less";

const OPEN_KEY = "octop-lite:recent-open";
const SHOW_COUNT = 20;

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
}: Props) {
  const [open, setOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem(OPEN_KEY) !== "0";
    } catch {
      return true;
    }
  });
  const [statusOpen, setStatusOpen] = useState(false);
  const [groupsOpen, setGroupsOpen] = useState(true);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const groupsState = useSessionGroups();
  const { entries, loading } = useCrossExpertSessions(agents, {
    limitPerAgent: 30,
    enabled: agents.length > 1,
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

  const status = useMemo(() => summarizeStatus(entries), [entries]);
  const visibleEntries = useMemo(
    () =>
      entries.filter(
        (e) => !groupsState.sessions[e.session.id]?.archived,
      ),
    [entries, groupsState],
  );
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

  if (agents.length <= 1) return null;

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
            <span className={styles.agentTag}>{agentName}</span>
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

  const statusTotal =
    status.running.length + status.awaiting.length + status.unread.length;
  const statusList = [
    ...status.awaiting.map((e) => ({ entry: e, label: "待确认" })),
    ...status.running.map((e) => ({ entry: e, label: "生成中" })),
    ...status.unread
      .filter((e) => !e.session.turnActive && !e.session.awaitingUser)
      .map((e) => ({ entry: e, label: "未读" })),
  ];

  return (
    <>
      {statusTotal > 0 ? (
        <div className={styles.statusBar} data-testid="lite-status-center">
          <button
            type="button"
            className={styles.statusBarHead}
            onClick={() => {
              if (status.awaiting.length === 1) {
                const e = status.awaiting[0];
                onSelect(e.session.id, e.agentId);
              } else {
                setStatusOpen((v) => !v);
              }
            }}
            aria-expanded={statusOpen}
          >
            {status.awaiting.length > 0 ? (
              <span className={cx(styles.badge, styles.badgeWait)}>
                待确认 {status.awaiting.length}
              </span>
            ) : null}
            {status.running.length > 0 ? (
              <span className={cx(styles.badge, styles.badgeRun)}>
                运行中 {status.running.length}
              </span>
            ) : null}
            {status.unreadTotal > 0 ? (
              <span className={styles.statusUnread}>
                未读 {status.unreadTotal}
              </span>
            ) : null}
            <span className={styles.chev}>{statusOpen ? "▾" : "▸"}</span>
          </button>
          {statusOpen
            ? statusList.map(({ entry, label }) => (
                <button
                  type="button"
                  key={`${entry.agentId}:${entry.session.id}`}
                  className={styles.statusRow}
                  onClick={() => onSelect(entry.session.id, entry.agentId)}
                >
                  <span
                    className={cx(
                      styles.badge,
                      label === "待确认" ? styles.badgeWait : styles.badgeRun,
                    )}
                  >
                    {label}
                  </span>
                  <span className={styles.recentTitle}>
                    {entry.session.name}
                  </span>
                  <span className={styles.agentTag}>{entry.agentName}</span>
                </button>
              ))
            : null}
        </div>
      ) : null}

      <div
        ref={sectionRef}
        className={cx(styles.recentSection, dragging && styles.recentDragging)}
        data-testid="lite-recent-sessions"
        style={
          open && height != null ? { height, maxHeight: "none" } : undefined
        }
      >
        <button
          type="button"
          className={cx(styles.recentHead, !open && styles.closed)}
          onClick={toggle}
          aria-expanded={open}
        >
          🕘 最近会话
          <span className={styles.chev}>▾</span>
        </button>
        {open ? (
          <div className={styles.recentList}>
            {loading && entries.length === 0 ? (
              <div className={styles.recentEmpty}>加载中…</div>
            ) : visibleEntries.length === 0 ? (
              <div className={styles.recentEmpty}>暂无会话</div>
            ) : (
              visibleEntries.slice(0, SHOW_COUNT).map(renderRow)
            )}
          </div>
        ) : null}
        {open ? (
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
