import { describe, expect, it } from "vitest";
import {
  MAX_SNAPSHOT_BYTES,
  decodeSnapshotItems,
  encodeSnapshotItems,
  mergeSnapshotIntoSidebarNav,
  shouldApplySnapshot,
  snapshotByteLength,
  type LiteSettingsSnapshot,
} from "./settingsSync";

function sampleSnapshot(
  overrides: Partial<LiteSettingsSnapshot> = {},
): LiteSettingsSnapshot {
  return {
    v: 1,
    updatedAt: 1766000000000,
    hiddenExperts: ["agent-a", "agent-b"],
    appearance: { preference: "dark", palette: "rose", customColor: "#db2777" },
    sessionGroups: {
      groups: [{ id: "g1", name: "工作分组", color: "#0f766e" }],
      sessions: {
        s1: {
          groupId: "g1",
          archived: true,
          agentId: "agent-a",
          agentName: "周报专家",
          title: "可信数据空间测试会话标题",
        },
      },
    },
    recentHeight: 520,
    folderCollapsed: ["agent-a", "agent-c"],
    sidebarMode: "experts",
    ...overrides,
  };
}

describe("settingsSync 编解码", () => {
  it("往返一致（含中文），条目 hidden 且 key 长度合理", () => {
    const snap = sampleSnapshot();
    const items = encodeSnapshotItems(snap);
    expect(items.length).toBeGreaterThan(1);
    for (const item of items) {
      expect(item.hidden).toBe(true);
      expect(item.key.startsWith("lite:")).toBe(true);
      expect(item.key.length).toBeLessThanOrEqual(185);
    }
    expect(decodeSnapshotItems(items)).toEqual(snap);
  });

  it("大快照分片序号连续可解码", () => {
    const sessions: LiteSettingsSnapshot["sessionGroups"]["sessions"] = {};
    for (let i = 0; i < 60; i += 1) {
      sessions[`s${i}`] = {
        groupId: null,
        archived: i % 2 === 0,
        agentId: `agent-${i}`,
        agentName: `专家${i}`,
        title: `会话标题编号${i}，带一些中文内容填充体积`,
      };
    }
    const snap = sampleSnapshot({
      sessionGroups: { groups: [], sessions },
    });
    const items = encodeSnapshotItems(snap);
    expect(items.length).toBeGreaterThan(5);
    expect(decodeSnapshotItems([...items].reverse())).toEqual(snap);
  });

  it("缺片/损坏/总数不一致返回 null 不崩", () => {
    const items = encodeSnapshotItems(sampleSnapshot());
    expect(decodeSnapshotItems(items.slice(1))).toBeNull();
    expect(decodeSnapshotItems([])).toBeNull();
    expect(decodeSnapshotItems(null)).toBeNull();
    expect(decodeSnapshotItems(undefined)).toBeNull();
    const corrupted = items.map((item, i) =>
      i === 0 ? { ...item, key: `${item.key}!!!` } : item,
    );
    expect(decodeSnapshotItems(corrupted)).toBeNull();
    const mismatched = items.map((item, i) =>
      i === 0
        ? { ...item, key: item.key.replace(/:(\d+):/, ":99:") }
        : item,
    );
    expect(decodeSnapshotItems(mismatched)).toBeNull();
    expect(
      decodeSnapshotItems([{ key: "lite:sync:v1:x:y:abc", hidden: true }]),
    ).toBeNull();
  });

  it("忽略非 lite 条目", () => {
    const snap = sampleSnapshot();
    const items = [
      { key: "chat" },
      { key: "experts", group: "settings", hidden: true },
      ...encodeSnapshotItems(snap),
    ];
    expect(decodeSnapshotItems(items)).toEqual(snap);
  });

  it("超限快照字节数可判定", () => {
    const sessions: LiteSettingsSnapshot["sessionGroups"]["sessions"] = {};
    for (let i = 0; i < 400; i += 1) {
      sessions[`session-${i}`] = {
        groupId: null,
        archived: false,
        agentId: `agent-${i}`,
        agentName: `专家${i}`,
        title: "很长的会话标题".repeat(10),
      };
    }
    const snap = sampleSnapshot({ sessionGroups: { groups: [], sessions } });
    expect(snapshotByteLength(snap)).toBeGreaterThan(MAX_SNAPSHOT_BYTES);
    expect(snapshotByteLength(sampleSnapshot())).toBeLessThan(
      MAX_SNAPSHOT_BYTES,
    );
  });
});

describe("mergeSnapshotIntoSidebarNav", () => {
  it("保留原有 groups 与非 lite 条目，只替换 lite 条目", () => {
    const existing = {
      groups: [{ id: "settings", name: null }, { id: "c_x", name: "我的组" }],
      items: [
        { key: "chat" },
        { key: "experts", group: "c_x" },
        { key: "tasks", hidden: true },
        { key: "lite:sync:v1:0:1:OLDOLD", hidden: true },
      ],
    };
    const snap = sampleSnapshot();
    const merged = mergeSnapshotIntoSidebarNav(existing, snap);
    expect(merged.groups).toEqual(existing.groups);
    expect(merged.items.slice(0, 3)).toEqual(existing.items.slice(0, 3));
    expect(merged.items.some((i) => i.key.includes("OLDOLD"))).toBe(false);
    expect(decodeSnapshotItems(merged.items)).toEqual(snap);
  });

  it("existing 为 null 时只含 lite 条目", () => {
    const snap = sampleSnapshot();
    const merged = mergeSnapshotIntoSidebarNav(null, snap);
    expect(merged.groups).toEqual([]);
    expect(merged.items.every((i) => i.key.startsWith("lite:"))).toBe(true);
    expect(decodeSnapshotItems(merged.items)).toEqual(snap);
  });
});

describe("shouldApplySnapshot", () => {
  it("服务端更新才应用，相等/更旧/无数据不应用", () => {
    const snap = sampleSnapshot({ updatedAt: 2000 });
    expect(shouldApplySnapshot(snap, 1000)).toBe(true);
    expect(shouldApplySnapshot(snap, 2000)).toBe(false);
    expect(shouldApplySnapshot(snap, 3000)).toBe(false);
    expect(shouldApplySnapshot(null, 0)).toBe(false);
  });
});

describe("settingsSync sidebarMode（v1.3.0）", () => {
  it("带 sidebarMode 的快照往返一致", () => {
    const snap = sampleSnapshot({ sidebarMode: "records" });
    expect(decodeSnapshotItems(encodeSnapshotItems(snap))).toEqual(snap);
  });

  it("旧快照无 sidebarMode 字段解码兼容（undefined 不覆盖本地）", () => {
    const snap = sampleSnapshot();
    delete snap.sidebarMode;
    const decoded = decodeSnapshotItems(encodeSnapshotItems(snap));
    expect(decoded).toEqual(snap);
    expect(decoded?.sidebarMode).toBeUndefined();
  });

  it("非法 sidebarMode 值被丢弃而非崩溃", () => {
    const snap = sampleSnapshot({
      sidebarMode: "bogus" as LiteSettingsSnapshot["sidebarMode"],
    });
    const decoded = decodeSnapshotItems(encodeSnapshotItems(snap));
    expect(decoded?.sidebarMode).toBeUndefined();
    expect(decoded?.hiddenExperts).toEqual(snap.hiddenExperts);
  });
});
