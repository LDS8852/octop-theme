/**
 * Octop Lite 增强：侧栏模式（记录 / 专家）。
 *
 * 记录模式（默认）：侧栏直接显示跨专家会话记录，不渲染专家行——
 * 隐藏专家不跨浏览器持久化时，不必每个新浏览器逐个隐藏。
 * 专家模式：官方原样（专家行 + 隐藏专家开关 + 最近会话区）。
 * 模式存 localStorage，并随 settingsSync 快照跨浏览器同步。
 */

export type SidebarMode = "records" | "experts";

export const SIDEBAR_MODE_KEY = "octop-lite:sidebar-mode";
export const SIDEBAR_MODE_CHANGED_EVENT = "octop-lite:sidebar-mode-changed";
export const DEFAULT_SIDEBAR_MODE: SidebarMode = "records";

/** 未设置/非法值一律回落默认记录模式 */
export function parseSidebarMode(raw: string | null | undefined): SidebarMode {
  return raw === "experts" || raw === "records" ? raw : DEFAULT_SIDEBAR_MODE;
}

export function serializeSidebarMode(mode: SidebarMode): string {
  return mode;
}

export function readSidebarMode(): SidebarMode {
  try {
    return parseSidebarMode(localStorage.getItem(SIDEBAR_MODE_KEY));
  } catch {
    return DEFAULT_SIDEBAR_MODE;
  }
}

export function writeSidebarMode(mode: SidebarMode): void {
  try {
    localStorage.setItem(SIDEBAR_MODE_KEY, serializeSidebarMode(mode));
  } catch {
    /* ignore */
  }
}
