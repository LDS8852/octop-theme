/**
 * Octop Lite 增强：运行状态中心（固定区常驻，不随侧栏滚动消失）。
 * 由经典 SessionList / 极简 MinimalAgentSessionNav 在新建会话按钮行下方、
 * 滚动区上方渲染；数据复用 crossExpertSessions 同一缓存/轮询（hook 内
 * 已做缓存命中与在途请求去重，与 RecentSessionsSection 双实例不重复请求）。
 * 无运行中/待确认/未读时不占位。
 */
import { useMemo, useState } from "react";
import cx from "classnames";
import type { OctopAgent } from "../context/AgentContext";
import {
  summarizeStatus,
  useCrossExpertSessions,
} from "./crossExpertSessions";
import styles from "./lite.module.less";

interface Props {
  agents: OctopAgent[];
  onSelect: (sessionId: string, agentId: string) => void;
}

export default function StatusCenter({ agents, onSelect }: Props) {
  const [statusOpen, setStatusOpen] = useState(false);
  const { entries } = useCrossExpertSessions(agents, {
    limitPerAgent: 30,
    enabled: agents.length > 1,
  });
  const status = useMemo(() => summarizeStatus(entries), [entries]);

  if (agents.length <= 1) return null;

  const statusTotal =
    status.running.length + status.awaiting.length + status.unread.length;
  if (statusTotal === 0) return null;

  const statusList = [
    ...status.awaiting.map((e) => ({ entry: e, label: "待确认" })),
    ...status.running.map((e) => ({ entry: e, label: "生成中" })),
    ...status.unread
      .filter((e) => !e.session.turnActive && !e.session.awaitingUser)
      .map((e) => ({ entry: e, label: "未读" })),
  ];

  return (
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
              <span className={styles.recentTitle}>{entry.session.name}</span>
              <span className={styles.agentTag}>{entry.agentName}</span>
            </button>
          ))
        : null}
    </div>
  );
}
