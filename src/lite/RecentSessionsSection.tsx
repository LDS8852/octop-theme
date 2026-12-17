/**
 * Octop Lite 增强：跨专家「最近会话」混合列表。
 * 挂在聊天侧栏（经典 SessionList / 极简 MinimalAgentSessionNav）顶部，
 * 不用先想进哪个专家，点开直接续聊。
 */
import { useCallback, useRef, useState } from "react";
import cx from "classnames";
import type { OctopAgent } from "../context/AgentContext";
import { useCrossExpertSessions } from "./crossExpertSessions";
import {
  RECENT_HEIGHT_KEY,
  clampRecentHeight,
  parseRecentHeight,
} from "./recentHeight";
import styles from "./lite.module.less";

const OPEN_KEY = "octop-lite:recent-open";
const SHOW_COUNT = 20;

function fmtTime(iso: string | null): string {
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
  const { entries, loading } = useCrossExpertSessions(agents, {
    limitPerAgent: 30,
    enabled: open && agents.length > 1,
  });
  // 用户拖拽高度（px）；null = 默认限高 min(440px, 48dvh)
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

  return (
    <div
      ref={sectionRef}
      className={cx(styles.recentSection, dragging && styles.recentDragging)}
      data-testid="lite-recent-sessions"
      style={
        open && height != null
          ? { height, maxHeight: "none" }
          : undefined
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
          ) : entries.length === 0 ? (
            <div className={styles.recentEmpty}>暂无会话</div>
          ) : (
            entries
              .slice(0, SHOW_COUNT)
              .map(({ session, agentId, agentName }) => (
                <button
                  type="button"
                  key={`${agentId}:${session.id}`}
                  className={cx(
                    styles.recentRow,
                    session.id === activeId && styles.active,
                  )}
                  onClick={() => onSelect(session.id, agentId)}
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
                        <span className={cx(styles.badge, styles.badgeRun)}>
                          生成中
                        </span>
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
                </button>
              ))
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
  );
}
