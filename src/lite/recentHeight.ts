/**
 * Octop Lite：最近会话区可拖拽高度的钳制与持久化解析。
 * 默认（未拖过/双击恢复）不设显式高度，走 CSS 限高 min(440px, 48dvh)；
 * 用户拖过后记住像素高度，下次打开恢复。
 */

export const RECENT_HEIGHT_KEY = "octop-lite:recent-height";
export const RECENT_MIN_HEIGHT = 120;
/** 最大高度占视口比例：专家全隐藏时能接近拉满，又给侧栏顶部留出空间 */
export const RECENT_MAX_DVH = 0.85;

export function recentMaxHeight(viewportHeight: number): number {
  return Math.max(240, Math.floor(viewportHeight * RECENT_MAX_DVH));
}

export function clampRecentHeight(
  height: number,
  viewportHeight: number,
): number {
  return Math.min(
    Math.max(Math.round(height), RECENT_MIN_HEIGHT),
    recentMaxHeight(viewportHeight),
  );
}

/** 解析持久化值；非法/缺失返回 null（用默认高度） */
export function parseRecentHeight(
  raw: string | null,
  viewportHeight: number,
): number | null {
  if (!raw) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return null;
  return clampRecentHeight(n, viewportHeight);
}
