/**
 * Octop Lite 增强：Ctrl/Cmd+K 全局标题搜索面板。
 * 搜会话标题 + 专家名（正文全文索引为后续版本预留，见 crossExpertSessions）。
 * 全局挂载于 AgentProvider 内，任意页面可唤起，Enter 直达会话。
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import cx from "classnames";
import { useAgent } from "../context/AgentContext";
import {
  filterByTitle,
  useCrossExpertSessions,
  type CrossExpertSession,
} from "./crossExpertSessions";
import { fmtTime } from "./RecentSessionsSection";
import styles from "./lite.module.less";

const MAX_RESULTS = 30;

/** 命中字高亮（仅原文包含时；拼音命中不高亮）。 */
function highlight(text: string, query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return text;
  const idx = text.toLowerCase().indexOf(q);
  if (idx < 0) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark className={styles.paletteMark}>
        {text.slice(idx, idx + q.length)}
      </mark>
      {text.slice(idx + q.length)}
    </>
  );
}

export default function TitleSearchPalette() {
  const { agents } = useAgent();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const { entries, loading } = useCrossExpertSessions(agents, {
    limitPerAgent: 100,
    enabled: open,
  });

  const results = useMemo(
    () => filterByTitle(entries, query).slice(0, MAX_RESULTS),
    [entries, query],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
        setQuery("");
        setSel(0);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (open) {
      const t = setTimeout(() => inputRef.current?.focus(), 30);
      return () => clearTimeout(t);
    }
  }, [open]);

  useEffect(() => setSel(0), [query]);

  if (!open) return null;

  const pick = (entry: CrossExpertSession | undefined) => {
    if (!entry) return;
    setOpen(false);
    navigate(`/chat/${entry.agentId}/${entry.session.id}`);
  };

  return (
    <div
      className={styles.paletteOverlay}
      onClick={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
      role="dialog"
      aria-label="搜索会话标题"
    >
      <div className={styles.palette}>
        <div className={styles.paletteHead}>
          <span aria-hidden>⌕</span>
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜标题/专家名，支持拼音首字母（如 zw）…"
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                setSel((prev) =>
                  Math.max(
                    0,
                    Math.min(
                      results.length - 1,
                      prev + (e.key === "ArrowDown" ? 1 : -1),
                    ),
                  ),
                );
              } else if (e.key === "Enter") {
                pick(results[sel]);
              } else if (e.key === "Escape") {
                setOpen(false);
              }
            }}
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="关闭搜索"
            style={{ background: "none", border: 0, cursor: "pointer" }}
          >
            ✕
          </button>
        </div>
        <div className={styles.paletteResults}>
          {loading && entries.length === 0 ? (
            <div className={styles.recentEmpty}>加载会话中…</div>
          ) : results.length === 0 ? (
            <div className={styles.recentEmpty}>
              没搜到「{query}」，换个标题关键词试试
            </div>
          ) : (
            results.map((entry, i) => (
              <button
                type="button"
                key={`${entry.agentId}:${entry.session.id}`}
                className={cx(styles.paletteRow, i === sel && styles.sel)}
                onMouseEnter={() => setSel(i)}
                onClick={() => pick(entry)}
              >
                {entry.session.pinned ? <span aria-label="置顶">📌</span> : null}
                <span className={styles.recentTitle}>
                  {highlight(entry.session.name, query)}
                </span>
                {entry.session.turnActive ? (
                  <span className={cx(styles.badge, styles.badgeRun)}>
                    生成中
                  </span>
                ) : entry.session.awaitingUser ? (
                  <span className={cx(styles.badge, styles.badgeWait)}>
                    待确认
                  </span>
                ) : null}
                <span className={styles.agentTag}>{entry.agentName}</span>
                <span className={styles.recentMeta}>
                  {fmtTime(entry.session.updatedAt)}
                </span>
              </button>
            ))
          )}
        </div>
        <div className={styles.paletteFoot}>
          <span>↑↓ 选择</span>
          <span>Enter 打开会话</span>
          <span>Esc 关闭</span>
          <span>共 {results.length} 条（标题搜索）</span>
        </div>
      </div>
    </div>
  );
}
