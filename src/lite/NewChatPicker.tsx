/**
 * Octop Lite 增强：全局「新建会话」按钮。
 * 点击（或 Ctrl/Cmd+Shift+O）先选专家，再走官方 onNewChat(agentId)
 * 在所选专家下新建会话（官方逻辑：切专家、跳 /chat/<agentId> 空会话、聚焦输入）。
 */
import { useEffect, useMemo, useRef, useState } from "react";
import cx from "classnames";
import type { OctopAgent } from "../context/AgentContext";
import { ExpertIcon } from "../pages/Experts/components/iconForName";
import { isAgentChatReady } from "../utils/agentError";
import styles from "./lite.module.less";
import { invalidateCrossExpertSessions } from "./crossExpertSessions";
import { suppressAgentExpand } from "./suppressAgentExpand";

interface Props {
  agents: OctopAgent[];
  onNewChat: (agentId: string) => void;
  /** 放在原「创建专家」按钮行内：占满剩余宽度、与刷新/排序图标同高 */
  inline?: boolean;
}

export default function NewChatPicker({ agents, onNewChat, inline }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const readyAgents = useMemo(
    () => agents.filter((a) => isAgentChatReady(a.state)),
    [agents],
  );
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return readyAgents;
    return readyAgents.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        (a.description ?? "").toLowerCase().includes(q),
    );
  }, [readyAgents, query]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        e.key.toLowerCase() === "o"
      ) {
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

  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-idx="${sel}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [sel]);

  if (agents.length === 0) return null;

  const pick = (agent: OctopAgent | undefined) => {
    if (!agent) return;
    setOpen(false);
    // Octop Lite: 只跳新会话，不自动展开该专家记录；并刷新最近会话
    suppressAgentExpand(agent.agent_id);
    onNewChat(agent.agent_id);
    invalidateCrossExpertSessions();
  };

  return (
    <>
      <button
        type="button"
        className={cx(styles.newChatBtn, inline && styles.newChatBtnInline)}
        onClick={() => {
          setOpen(true);
          setQuery("");
          setSel(0);
        }}
        title="新建会话（Ctrl+Shift+O）"
        data-testid="lite-new-chat"
      >
        <span className={styles.newChatLabel}>
          <span aria-hidden>＋</span> 新建会话
        </span>
        <span className={styles.newChatKbd}>Ctrl+Shift+O</span>
      </button>
      {open ? (
        <div
          className={styles.paletteOverlay}
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
          role="dialog"
          aria-label="选择专家新建会话"
        >
          <div className={styles.palette}>
            <div className={styles.paletteHead}>
              <span aria-hidden>＋</span>
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setSel((s) => Math.min(s + 1, results.length - 1));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setSel((s) => Math.max(s - 1, 0));
                  } else if (e.key === "Enter") {
                    e.preventDefault();
                    pick(results[sel]);
                  } else if (e.key === "Escape") {
                    setOpen(false);
                  }
                }}
                placeholder="选择专家，在其下新建会话…"
                aria-label="搜索专家"
              />
            </div>
            <div className={styles.paletteResults} ref={listRef}>
              {results.length === 0 ? (
                <div className={styles.recentEmpty}>没有可聊天的专家</div>
              ) : (
                results.map((agent, i) => (
                  <button
                    type="button"
                    key={agent.agent_id}
                    data-idx={i}
                    className={cx(styles.paletteRow, i === sel && styles.sel)}
                    onMouseEnter={() => setSel(i)}
                    onClick={() => pick(agent)}
                  >
                    <span className={styles.pickerAvatar}>
                      <ExpertIcon
                        iconUrl={agent.icon_url}
                        iconName={agent.icon_name}
                        size={agent.icon_url?.trim() ? 22 : 14}
                      />
                    </span>
                    <span className={styles.pickerMain}>
                      <span className={styles.pickerName}>{agent.name}</span>
                      {agent.description ? (
                        <span className={styles.pickerDesc}>
                          {agent.description}
                        </span>
                      ) : null}
                    </span>
                  </button>
                ))
              )}
            </div>
            <div className={styles.paletteFoot}>
              <span>↑↓ 选择</span>
              <span>Enter 新建会话</span>
              <span>Esc 关闭</span>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
