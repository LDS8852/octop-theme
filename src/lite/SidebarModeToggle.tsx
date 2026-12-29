/**
 * Octop Lite 增强：侧栏「记录 / 专家」模式切换（紧凑分段控件）。
 * 经典 SessionList 与极简 MinimalAgentSessionNav 共用，挂在固定区
 * StatusCenter 下方，两种模式下都可达。模式变更写 localStorage、
 * 广播同页事件，并通知 settingsSync 跨浏览器同步。
 */
import { useCallback, useEffect, useState } from "react";
import cx from "classnames";
import {
  SIDEBAR_MODE_CHANGED_EVENT,
  readSidebarMode,
  writeSidebarMode,
  type SidebarMode,
} from "./sidebarMode";
import {
  LITE_SETTINGS_APPLIED_EVENT,
  notifyLiteSettingsChanged,
} from "./settingsSyncBus";
import styles from "./lite.module.less";

export function useSidebarMode(): [SidebarMode, (mode: SidebarMode) => void] {
  const [mode, setMode] = useState<SidebarMode>(() => readSidebarMode());

  useEffect(() => {
    const refresh = () => setMode(readSidebarMode());
    window.addEventListener(SIDEBAR_MODE_CHANGED_EVENT, refresh);
    // 服务端设置快照应用后重读（跨浏览器同步来的模式）
    window.addEventListener(LITE_SETTINGS_APPLIED_EVENT, refresh);
    return () => {
      window.removeEventListener(SIDEBAR_MODE_CHANGED_EVENT, refresh);
      window.removeEventListener(LITE_SETTINGS_APPLIED_EVENT, refresh);
    };
  }, []);

  const change = useCallback((next: SidebarMode) => {
    writeSidebarMode(next);
    setMode(next);
    window.dispatchEvent(new Event(SIDEBAR_MODE_CHANGED_EVENT));
    notifyLiteSettingsChanged();
  }, []);

  return [mode, change];
}

interface Props {
  mode: SidebarMode;
  onChange: (mode: SidebarMode) => void;
}

export default function SidebarModeToggle({ mode, onChange }: Props) {
  return (
    <div
      className={styles.modeToggle}
      role="group"
      aria-label="侧栏模式"
      data-testid="lite-sidebar-mode"
    >
      <button
        type="button"
        className={cx(styles.modeBtn, mode === "records" && styles.modeActive)}
        aria-pressed={mode === "records"}
        title="记录模式：直接显示跨专家会话记录"
        onClick={() => onChange("records")}
      >
        记录
      </button>
      <button
        type="button"
        className={cx(styles.modeBtn, mode === "experts" && styles.modeActive)}
        aria-pressed={mode === "experts"}
        title="专家模式：按专家分组显示（官方原样）"
        onClick={() => onChange("experts")}
      >
        专家
      </button>
    </div>
  );
}
