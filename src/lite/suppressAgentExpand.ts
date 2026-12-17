/**
 * Octop Lite 增强：新建会话后不自动展开对应专家的会话记录。
 * 官方经典布局 expandedAgentId 恒为当前专家、极简布局 effect 强制
 * 打开当前专家文件夹；全局「新建会话」选专家后只跳新会话本身，
 * 记录保持折叠（用户主要从最近会话续聊）。手动点专家行/文件夹
 * 展开时清除抑制。
 */
import { useEffect, useState } from "react";

let suppressedAgentId: string | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((fn) => fn());
}

export function suppressAgentExpand(agentId: string) {
  suppressedAgentId = agentId;
  emit();
}

export function clearSuppressAgentExpand(agentId?: string) {
  if (agentId && suppressedAgentId !== agentId) return;
  if (suppressedAgentId === null) return;
  suppressedAgentId = null;
  emit();
}

export function isAgentExpandSuppressed(agentId: string | null): boolean {
  return agentId !== null && suppressedAgentId === agentId;
}

/** 订阅抑制状态变化（新建会话标记 / 手动展开清除）。 */
export function useSuppressedAgentId(): string | null {
  const [value, setValue] = useState(suppressedAgentId);
  useEffect(() => {
    const fn = () => setValue(suppressedAgentId);
    listeners.add(fn);
    fn();
    return () => {
      listeners.delete(fn);
    };
  }, []);
  return value;
}
