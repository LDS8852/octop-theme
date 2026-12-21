/**
 * Octop Lite 设置同步的事件总线（零依赖，避免 settingsSync 与各设置
 * 存储模块互相 import 成环）：各写入处只发事件，settingsSync 监听后
 * 防抖回写服务端；服务端快照应用到本地后发 applied 事件，各 hook
 * 监听后重读 localStorage 刷新状态。
 */

/** 本地设置变更（隐藏专家/配色/分组/高度/折叠写入后） */
export const LITE_SETTINGS_CHANGED_EVENT = "octop-lite:settings-changed";
/** 服务端快照已应用到 localStorage，各状态持有者应重读 */
export const LITE_SETTINGS_APPLIED_EVENT = "octop-lite:settings-applied";

/** 借道 sidebar_nav 时 Lite 设置条目的 key 前缀 */
export const LITE_SETTINGS_KEY_PREFIX = "lite:";

export function isLiteSettingsKey(key: string): boolean {
  return key.startsWith(LITE_SETTINGS_KEY_PREFIX);
}

/** 极简布局专家文件夹折叠偏好键（MinimalAgentSessionNav 与同步共用） */
export const FOLDER_COLLAPSED_KEY = "octop:minimal-agent-folders-collapsed";

export function notifyLiteSettingsChanged(): void {
  try {
    window.dispatchEvent(new Event(LITE_SETTINGS_CHANGED_EVENT));
  } catch {
    /* 非浏览器环境（单测）忽略 */
  }
}

export function notifyLiteSettingsApplied(): void {
  try {
    window.dispatchEvent(new Event(LITE_SETTINGS_APPLIED_EVENT));
  } catch {
    /* ignore */
  }
}
