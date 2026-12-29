/**
 * Octop Lite 增强：主题设置跨浏览器同步（v1.2.0）。
 *
 * 背景：隐藏专家、配色、会话分组、最近会话高度、专家文件夹折叠都只存
 * localStorage，换电脑/浏览器要重新设置。服务端 /preferences 字段写死、
 * 无通用 KV，但 sidebar_nav.items 的 key 后端不校验格式，官方前端渲染/
 * 编辑器忽略未知 key。借道：把 Lite 设置快照 JSON 编码为若干
 * { key: "lite:sync:v1:<序号>:<总数>:<base64url分片>", hidden: true }
 * 条目存入 sidebar_nav，官方导航 groups 与非 lite: 条目原样保留。
 *
 * 同步模型：last-write-wins。快照带 updatedAt；启动时服务端更新则应用
 * 到本地，本地变更防抖 800ms 后 GET 最新偏好、合并替换 lite: 条目再
 * PATCH。失败静默保留本地，下次变更再试。本地 localStorage 始终是
 * 运行时数据源，服务端只是跨浏览器搬运层。
 *
 * 风险：切回官方主题时，官方 sectionsFromLayout 会把「只有 lite: 条目」
 * 的 layout 误判为全部导航隐藏（Lite 内已做防护，官方没有）；在官方
 * 主题的导航自定义器里重置/保存也可能丢弃 lite: 条目。官方若给
 * sidebar_nav key 加校验，同步会静默失效、退回纯本地。
 */
import {
  preferencesApi,
  type SidebarNavItemPref,
  type SidebarNavLayoutPref,
} from "../api/modules/preferences";
import {
  hiddenExpertsStorageKey,
  readHiddenExpertIds,
} from "../pages/Chat/utils/hiddenExpertsPrefs";
import {
  defaultAppearance,
  readStoredAppearance,
  userAppearanceStorageKey,
  type StoredAppearance,
} from "../styles/appearanceStorage";
import { RECENT_HEIGHT_KEY } from "./recentHeight";
import {
  DEFAULT_SIDEBAR_MODE,
  SIDEBAR_MODE_KEY,
  parseSidebarMode,
  serializeSidebarMode,
  type SidebarMode,
} from "./sidebarMode";
import {
  SESSION_GROUPS_CHANGE_EVENT,
  SESSION_GROUPS_KEY,
  loadGroupsState,
  parseGroupsState,
  type SessionGroupsState,
} from "./sessionGroups";
import {
  FOLDER_COLLAPSED_KEY,
  LITE_SETTINGS_CHANGED_EVENT,
  isLiteSettingsKey,
  notifyLiteSettingsApplied,
} from "./settingsSyncBus";

export interface LiteSettingsSnapshot {
  v: 1;
  updatedAt: number;
  hiddenExperts: string[];
  appearance: StoredAppearance;
  sessionGroups: SessionGroupsState;
  /** null = 未拖过（默认高度） */
  recentHeight: number | null;
  /** null = 从未存过折叠偏好（走默认折叠逻辑） */
  folderCollapsed: string[] | null;
  /** 侧栏模式（v1.3.0 新增可选字段；旧快照无此字段，解码为 undefined 不覆盖本地） */
  sidebarMode?: SidebarMode;
}

export const SETTINGS_SYNC_META_KEY = "octop-lite:settings-sync-meta";
/** 快照 JSON 上限，超限跳过上传（防分组膨胀撑爆偏好），本地照常 */
export const MAX_SNAPSHOT_BYTES = 32 * 1024;
/** 每片 base64url 字符数，key 总长约 180 内 */
const CHUNK_CHARS = 160;
const KEY_PREFIX = "lite:sync:v1:";
const UPLOAD_DEBOUNCE_MS = 800;

/* ---------------- 编解码 ---------------- */

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function base64UrlToBytes(text: string): Uint8Array {
  const b64 = text.replace(/-/g, "+").replace(/_/g, "/");
  const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function snapshotJson(snapshot: LiteSettingsSnapshot): string {
  return JSON.stringify(snapshot);
}

export function snapshotByteLength(snapshot: LiteSettingsSnapshot): number {
  return new TextEncoder().encode(snapshotJson(snapshot)).length;
}

/** 快照内容指纹（不含 updatedAt），用于跳过无变化的回写 */
function snapshotContentKey(snapshot: LiteSettingsSnapshot): string {
  const { updatedAt: _ignored, ...rest } = snapshot;
  return JSON.stringify(rest);
}

export function encodeSnapshotItems(
  snapshot: LiteSettingsSnapshot,
): SidebarNavItemPref[] {
  const encoded = bytesToBase64Url(
    new TextEncoder().encode(snapshotJson(snapshot)),
  );
  const total = Math.max(1, Math.ceil(encoded.length / CHUNK_CHARS));
  const items: SidebarNavItemPref[] = [];
  for (let i = 0; i < total; i += 1) {
    const chunk = encoded.slice(i * CHUNK_CHARS, (i + 1) * CHUNK_CHARS);
    items.push({ key: `${KEY_PREFIX}${i}:${total}:${chunk}`, hidden: true });
  }
  return items;
}

function parseSnapshot(data: unknown): LiteSettingsSnapshot | null {
  if (!data || typeof data !== "object") return null;
  const obj = data as Record<string, unknown>;
  if (obj.v !== 1 || typeof obj.updatedAt !== "number") return null;
  const stringList = (value: unknown): string[] =>
    Array.isArray(value)
      ? value.filter((x): x is string => typeof x === "string")
      : [];
  const appearance =
    obj.appearance && typeof obj.appearance === "object"
      ? (obj.appearance as StoredAppearance)
      : defaultAppearance();
  return {
    v: 1,
    updatedAt: obj.updatedAt,
    hiddenExperts: stringList(obj.hiddenExperts),
    appearance,
    sessionGroups: parseGroupsState(
      obj.sessionGroups ? JSON.stringify(obj.sessionGroups) : null,
    ),
    recentHeight:
      typeof obj.recentHeight === "number" && obj.recentHeight > 0
        ? obj.recentHeight
        : null,
    folderCollapsed: Array.isArray(obj.folderCollapsed)
      ? stringList(obj.folderCollapsed)
      : null,
    ...(obj.sidebarMode === "records" || obj.sidebarMode === "experts"
      ? { sidebarMode: obj.sidebarMode }
      : {}),
  };
}

/** 从 sidebar_nav 条目解码快照；缺片/总数不一致/损坏一律返回 null 不崩 */
export function decodeSnapshotItems(
  items: SidebarNavItemPref[] | undefined | null,
): LiteSettingsSnapshot | null {
  if (!items) return null;
  const chunks = new Map<number, string>();
  let total: number | null = null;
  for (const item of items) {
    if (!item.key.startsWith(KEY_PREFIX)) continue;
    const rest = item.key.slice(KEY_PREFIX.length);
    const first = rest.indexOf(":");
    const second = first < 0 ? -1 : rest.indexOf(":", first + 1);
    if (first < 0 || second < 0) return null;
    const index = Number(rest.slice(0, first));
    const count = Number(rest.slice(first + 1, second));
    const chunk = rest.slice(second + 1);
    if (
      !Number.isInteger(index) ||
      !Number.isInteger(count) ||
      count <= 0 ||
      index < 0 ||
      index >= count ||
      !chunk
    ) {
      return null;
    }
    if (total === null) total = count;
    else if (total !== count) return null;
    if (chunks.has(index)) return null;
    chunks.set(index, chunk);
  }
  if (total === null || chunks.size !== total) return null;
  let joined = "";
  for (let i = 0; i < total; i += 1) {
    const chunk = chunks.get(i);
    if (chunk === undefined) return null;
    joined += chunk;
  }
  try {
    const json = new TextDecoder().decode(base64UrlToBytes(joined));
    return parseSnapshot(JSON.parse(json) as unknown);
  } catch {
    return null;
  }
}

/**
 * 把快照条目合并进现有 sidebar_nav：原有 groups 与非 lite: 条目原样
 * 保留（绝不 clobber 官方导航布局），只替换 lite: 条目。
 */
export function mergeSnapshotIntoSidebarNav(
  existing: SidebarNavLayoutPref | null | undefined,
  snapshot: LiteSettingsSnapshot,
): SidebarNavLayoutPref {
  const kept = (existing?.items ?? []).filter(
    (item) => !isLiteSettingsKey(item.key),
  );
  return {
    groups: existing?.groups ?? [],
    items: [...kept, ...encodeSnapshotItems(snapshot)],
  };
}

/** 服务端快照是否比本地同步元数据新（应应用到本地） */
export function shouldApplySnapshot(
  snapshot: LiteSettingsSnapshot | null,
  metaUpdatedAt: number,
): boolean {
  return snapshot !== null && snapshot.updatedAt > metaUpdatedAt;
}

/* ---------------- 本地收集 / 应用 ---------------- */

function readFolderCollapsed(): string[] | null {
  try {
    const raw = localStorage.getItem(FOLDER_COLLAPSED_KEY);
    if (raw === null) return null;
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string")
      : null;
  } catch {
    return null;
  }
}

export function collectSnapshot(
  userId: number,
  updatedAt: number,
): LiteSettingsSnapshot {
  let recentHeight: number | null = null;
  try {
    const raw = localStorage.getItem(RECENT_HEIGHT_KEY);
    const n = raw === null ? NaN : Number(raw);
    recentHeight = Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    recentHeight = null;
  }
  return {
    v: 1,
    updatedAt,
    hiddenExperts: [...readHiddenExpertIds(userId)],
    appearance: readStoredAppearance(userId),
    sessionGroups: loadGroupsState(),
    recentHeight,
    folderCollapsed: readFolderCollapsed(),
    sidebarMode: (() => {
      try {
        return parseSidebarMode(localStorage.getItem(SIDEBAR_MODE_KEY));
      } catch {
        return DEFAULT_SIDEBAR_MODE;
      }
    })(),
  };
}

/** 本地是否有值得作为初始值上传的设置（全默认则不上传，免得覆盖服务端） */
export function hasLocalSettings(userId: number): boolean {
  const snap = collectSnapshot(userId, 0);
  if (snap.hiddenExperts.length > 0) return true;
  if (
    snap.sessionGroups.groups.length > 0 ||
    Object.keys(snap.sessionGroups.sessions).length > 0
  ) {
    return true;
  }
  if (snap.recentHeight !== null) return true;
  if (snap.folderCollapsed !== null) return true;
  if (snap.sidebarMode && snap.sidebarMode !== DEFAULT_SIDEBAR_MODE) {
    return true;
  }
  return (
    JSON.stringify(snap.appearance) !== JSON.stringify(defaultAppearance())
  );
}

/**
 * 把快照写回各 localStorage 键并通知状态持有者重读。直接写键而非走
 * 各写入函数，避免触发变更事件造成回写循环。
 */
export function applySnapshot(
  snapshot: LiteSettingsSnapshot,
  userId: number,
): void {
  try {
    const hiddenKey = hiddenExpertsStorageKey(userId);
    if (snapshot.hiddenExperts.length === 0) {
      localStorage.removeItem(hiddenKey);
    } else {
      localStorage.setItem(hiddenKey, JSON.stringify(snapshot.hiddenExperts));
    }
    localStorage.setItem(
      userAppearanceStorageKey(userId),
      JSON.stringify(snapshot.appearance),
    );
    localStorage.setItem(
      SESSION_GROUPS_KEY,
      JSON.stringify(snapshot.sessionGroups),
    );
    if (snapshot.recentHeight === null) {
      localStorage.removeItem(RECENT_HEIGHT_KEY);
    } else {
      localStorage.setItem(RECENT_HEIGHT_KEY, String(snapshot.recentHeight));
    }
    if (snapshot.folderCollapsed === null) {
      localStorage.removeItem(FOLDER_COLLAPSED_KEY);
    } else {
      localStorage.setItem(
        FOLDER_COLLAPSED_KEY,
        JSON.stringify(snapshot.folderCollapsed),
      );
    }
    // 旧快照无 sidebarMode 时不覆盖本地模式
    if (snapshot.sidebarMode) {
      localStorage.setItem(
        SIDEBAR_MODE_KEY,
        serializeSidebarMode(snapshot.sidebarMode),
      );
    }
  } catch {
    /* quota / private mode：应用失败保留本地现状 */
    return;
  }
  window.dispatchEvent(new Event(SESSION_GROUPS_CHANGE_EVENT));
  notifyLiteSettingsApplied();
}

/* ---------------- 同步元数据 ---------------- */

interface SyncMeta {
  userId: number;
  updatedAt: number;
}

function readMeta(userId: number): number {
  try {
    const raw = localStorage.getItem(SETTINGS_SYNC_META_KEY);
    if (!raw) return 0;
    const meta = JSON.parse(raw) as Partial<SyncMeta>;
    return meta.userId === userId && typeof meta.updatedAt === "number"
      ? meta.updatedAt
      : 0;
  } catch {
    return 0;
  }
}

function writeMeta(userId: number, updatedAt: number): void {
  try {
    localStorage.setItem(
      SETTINGS_SYNC_META_KEY,
      JSON.stringify({ userId, updatedAt } satisfies SyncMeta),
    );
  } catch {
    /* ignore */
  }
}

/* ---------------- 运行时 ---------------- */

let currentUserId: number | null = null;
let initialized = false;
let dirty = false;
let uploading = false;
let uploadTimer: ReturnType<typeof setTimeout> | null = null;
let lastSyncedContent: string | null = null;
let listenerInstalled = false;

async function uploadNow(): Promise<void> {
  const userId = currentUserId;
  if (userId === null || uploading) return;
  uploading = true;
  dirty = false;
  try {
    const snapshot = collectSnapshot(userId, Date.now());
    if (snapshotByteLength(snapshot) > MAX_SNAPSHOT_BYTES) {
      console.warn(
        "[octop-lite] 设置快照超过 32KB，跳过跨浏览器同步上传（本地设置不受影响）",
      );
      return;
    }
    if (snapshotContentKey(snapshot) === lastSyncedContent) return;
    const prefs = await preferencesApi.get();
    if (currentUserId !== userId) return;
    const merged = mergeSnapshotIntoSidebarNav(prefs.sidebar_nav, snapshot);
    await preferencesApi.patch({ sidebar_nav: merged });
    if (currentUserId !== userId) return;
    writeMeta(userId, snapshot.updatedAt);
    lastSyncedContent = snapshotContentKey(snapshot);
  } catch {
    // 静默保留本地；下次变更再试
    dirty = true;
  } finally {
    uploading = false;
    if (dirty && currentUserId !== null) scheduleUpload();
  }
}

function scheduleUpload(): void {
  if (!initialized || currentUserId === null) return;
  if (uploadTimer !== null) clearTimeout(uploadTimer);
  uploadTimer = setTimeout(() => {
    uploadTimer = null;
    void uploadNow();
  }, UPLOAD_DEBOUNCE_MS);
}

function onSettingsChanged(): void {
  if (currentUserId === null) return;
  dirty = true;
  scheduleUpload();
}

/**
 * 登录后启动同步（AuthGuard 在拿到当前用户时调用；登出传 null）。
 * 服务端快照更新 → 应用到本地；服务端无数据/更旧而本地有设置 →
 * 上传本地为初始值（也覆盖 lite: 条目被官方自定义器清掉后的自愈）。
 */
export function initSettingsSync(userId: number | null): void {
  if (!listenerInstalled && typeof window !== "undefined") {
    listenerInstalled = true;
    window.addEventListener(LITE_SETTINGS_CHANGED_EVENT, onSettingsChanged);
  }
  if (userId === currentUserId && initialized) return;
  currentUserId = userId;
  initialized = false;
  lastSyncedContent = null;
  if (uploadTimer !== null) {
    clearTimeout(uploadTimer);
    uploadTimer = null;
  }
  if (userId === null) return;

  void (async () => {
    try {
      const prefs = await preferencesApi.get();
      if (currentUserId !== userId) return;
      const snapshot = decodeSnapshotItems(prefs.sidebar_nav?.items);
      const meta = readMeta(userId);
      if (shouldApplySnapshot(snapshot, meta) && snapshot) {
        applySnapshot(snapshot, userId);
        writeMeta(userId, snapshot.updatedAt);
        lastSyncedContent = snapshotContentKey(snapshot);
      } else if (snapshot && snapshot.updatedAt === meta) {
        lastSyncedContent = snapshotContentKey(snapshot);
      } else if (hasLocalSettings(userId)) {
        dirty = true;
      }
    } catch {
      // 拉取失败静默：本地照常，变更回写时再 GET 合并
    } finally {
      if (currentUserId === userId) {
        initialized = true;
        if (dirty) scheduleUpload();
      }
    }
  })();
}
