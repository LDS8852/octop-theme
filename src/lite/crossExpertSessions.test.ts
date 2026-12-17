import { describe, expect, it } from "vitest";
import {
  filterByTitle,
  mergeCrossExpertSessions,
  summarizeStatus,
  type CrossExpertSession,
} from "./crossExpertSessions";
import type { Session } from "../pages/Chat/hooks/useSessions";

function entry(
  id: string,
  name: string,
  agentName: string,
  updatedAt: string | null,
  pinned = false,
): CrossExpertSession {
  const session = {
    id,
    name,
    threadId: id,
    updatedAt,
    channelType: "dashboard",
    pinned,
  } as Session;
  return { session, agentId: agentName, agentName };
}

describe("mergeCrossExpertSessions", () => {
  it("置顶优先，其次按最近活跃跨专家混合排序", () => {
    const merged = mergeCrossExpertSessions([
      entry("1", "旧会话", "专家A", "2026-12-10T10:00:00Z"),
      entry("2", "新会话", "专家B", "2026-12-16T10:00:00Z"),
      entry("3", "置顶旧会话", "专家A", "2026-12-01T10:00:00Z", true),
    ]);
    expect(merged.map((e) => e.session.id)).toEqual(["3", "2", "1"]);
  });

  it("按最新更新时间排序：旧创建但刚续聊的会话排在新创建旧更新之前", () => {
    const merged = mergeCrossExpertSessions([
      entry("new-created", "昨天新建、昨天用完", "专家A", "2026-12-16T09:00:00Z"),
      entry("old-created", "上周创建、刚刚续聊", "专家B", "2026-12-17T17:00:00Z"),
      entry("pinned-old", "置顶旧会话", "专家A", "2026-12-01T10:00:00Z", true),
    ]);
    expect(merged.map((e) => e.session.id)).toEqual([
      "pinned-old",
      "old-created",
      "new-created",
    ]);
  });

  it("无更新时间的会话排最后", () => {
    const merged = mergeCrossExpertSessions([
      entry("1", "空会话", "专家A", null),
      entry("2", "有时间", "专家A", "2026-12-16T10:00:00Z"),
    ]);
    expect(merged.map((e) => e.session.id)).toEqual(["2", "1"]);
  });
});

describe("filterByTitle", () => {
  const entries = [
    entry("1", "Magpie 限流分析", "NAS 运维", "2026-12-16T10:00:00Z"),
    entry("2", "周报润色", "文字工匠", "2026-12-16T09:00:00Z"),
  ];

  it("按标题匹配（大小写不敏感）", () => {
    expect(filterByTitle(entries, "magpie")).toHaveLength(1);
  });

  it("按专家名匹配", () => {
    expect(filterByTitle(entries, "文字")).toHaveLength(1);
  });

  it("空查询返回全部", () => {
    expect(filterByTitle(entries, "  ")).toHaveLength(2);
  });
});

describe("summarizeStatus", () => {
  it("汇总运行中/待确认/未读", () => {
    const mk = (id: string, extra: object) => {
      const e = entry(id, id, "专家A", null);
      Object.assign(e.session, extra);
      return e;
    };
    const summary = summarizeStatus([
      mk("1", { turnActive: true }),
      mk("2", { awaitingUser: true }),
      mk("3", { unreadCount: 2 }),
      mk("4", { turnActive: true, awaitingUser: true, unreadCount: 1 }),
      mk("5", {}),
    ]);
    expect(summary.running).toHaveLength(2);
    expect(summary.awaiting).toHaveLength(1);
    expect(summary.unreadTotal).toBe(3);
  });
});
