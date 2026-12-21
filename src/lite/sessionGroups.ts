/**
 * Octop Lite 增强：会话本地分组 / 归档（localStorage，不依赖后端）。
 * 以 sessionId 为键存 { groupId, archived, agentId, agentName, title }，
 * 标题/专家名一并存，分组区无需再拉接口即可渲染与跳转。
 */
import { useEffect, useState } from "react";
import { notifyLiteSettingsChanged } from "./settingsSyncBus";

export const SESSION_GROUPS_KEY = "octop-lite:session-groups";
export const SESSION_GROUPS_CHANGE_EVENT =
  "octop-lite:session-groups-change";
const CHANGE_EVENT = SESSION_GROUPS_CHANGE_EVENT;

export interface SessionGroup {
  id: string;
  name: string;
  color: string;
}

export interface SessionGroupMeta {
  groupId: string | null;
  archived: boolean;
  agentId: string;
  agentName: string;
  title: string;
}

export interface SessionGroupsState {
  groups: SessionGroup[];
  sessions: Record<string, SessionGroupMeta>;
}

export const GROUP_COLORS = [
  "#0f766e",
  "#d97706",
  "#2563eb",
  "#7c3aed",
  "#db2777",
  "#64748b",
];

export function emptyGroupsState(): SessionGroupsState {
  return { groups: [], sessions: {} };
}

export function parseGroupsState(raw: string | null): SessionGroupsState {
  if (!raw) return emptyGroupsState();
  try {
    const data = JSON.parse(raw) as Partial<SessionGroupsState>;
    const groups = Array.isArray(data.groups)
      ? data.groups.filter(
          (g): g is SessionGroup =>
            !!g &&
            typeof g.id === "string" &&
            typeof g.name === "string" &&
            typeof g.color === "string",
        )
      : [];
    const sessions: Record<string, SessionGroupMeta> = {};
    if (data.sessions && typeof data.sessions === "object") {
      for (const [id, meta] of Object.entries(data.sessions)) {
        if (meta && typeof meta === "object") {
          sessions[id] = {
            groupId: typeof meta.groupId === "string" ? meta.groupId : null,
            archived: meta.archived === true,
            agentId: typeof meta.agentId === "string" ? meta.agentId : "",
            agentName:
              typeof meta.agentName === "string" ? meta.agentName : "",
            title: typeof meta.title === "string" ? meta.title : "",
          };
        }
      }
    }
    return { groups, sessions };
  } catch {
    return emptyGroupsState();
  }
}

export function loadGroupsState(): SessionGroupsState {
  try {
    return parseGroupsState(localStorage.getItem(SESSION_GROUPS_KEY));
  } catch {
    return emptyGroupsState();
  }
}

export function saveGroupsState(state: SessionGroupsState): void {
  try {
    localStorage.setItem(SESSION_GROUPS_KEY, JSON.stringify(state));
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
  notifyLiteSettingsChanged();
}

function update(mutator: (state: SessionGroupsState) => SessionGroupsState) {
  saveGroupsState(mutator(loadGroupsState()));
}

export function createGroup(name: string, color?: string): SessionGroup {
  const group: SessionGroup = {
    id: `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim() || "未命名分组",
    color: color ?? GROUP_COLORS[0],
  };
  update((s) => ({ ...s, groups: [...s.groups, group] }));
  return group;
}

export function deleteGroup(groupId: string): void {
  update((s) => ({
    groups: s.groups.filter((g) => g.id !== groupId),
    sessions: Object.fromEntries(
      Object.entries(s.sessions).map(([id, meta]) => [
        id,
        meta.groupId === groupId ? { ...meta, groupId: null } : meta,
      ]),
    ),
  }));
}

export interface SessionRef {
  sessionId: string;
  agentId: string;
  agentName: string;
  title: string;
}

function upsert(
  state: SessionGroupsState,
  ref: SessionRef,
  patch: Partial<SessionGroupMeta>,
): SessionGroupsState {
  const prev = state.sessions[ref.sessionId];
  return {
    ...state,
    sessions: {
      ...state.sessions,
      [ref.sessionId]: {
        groupId: prev?.groupId ?? null,
        archived: prev?.archived ?? false,
        agentId: ref.agentId || prev?.agentId || "",
        agentName: ref.agentName || prev?.agentName || "",
        title: ref.title || prev?.title || "",
        ...patch,
      },
    },
  };
}

export function moveSessionToGroup(
  ref: SessionRef,
  groupId: string | null,
): void {
  update((s) => upsert(s, ref, { groupId }));
}

export function setSessionArchived(ref: SessionRef, archived: boolean): void {
  update((s) => upsert(s, ref, { archived }));
}

/** 订阅分组状态变化（同页多组件同步）。 */
export function useSessionGroups(): SessionGroupsState {
  const [state, setState] = useState<SessionGroupsState>(loadGroupsState);
  useEffect(() => {
    const refresh = () => setState(loadGroupsState());
    window.addEventListener(CHANGE_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(CHANGE_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  return state;
}
