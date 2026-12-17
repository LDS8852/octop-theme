import { describe, expect, it } from "vitest";
import { pinyinForms, searchSessions } from "./searchMatch";
import type { CrossExpertSession } from "./crossExpertSessions";
import type { Session } from "../pages/Chat/hooks/useSessions";

function entry(
  id: string,
  name: string,
  agentName = "专家A",
  pinned = false,
): CrossExpertSession {
  const session = {
    id,
    name,
    threadId: id,
    updatedAt: new Date().toISOString(),
    channelType: "dashboard",
    pinned,
  } as Session;
  return { session, agentId: agentName, agentName };
}

describe("pinyinForms", () => {
  it("中文转全拼与首字母", () => {
    const forms = pinyinForms("周报汇总");
    expect(forms.initials).toBe("zbhz");
    expect(forms.full).toContain("zhoubao");
  });
});

describe("searchSessions", () => {
  const entries = [
    entry("1", "周报汇总"),
    entry("2", "项目周会纪要"),
    entry("3", "预算表", "财务专家"),
  ];

  it("拼音首字母命中", () => {
    const hits = searchSessions(entries, "zb");
    expect(hits[0]?.session.id).toBe("1");
  });

  it("标题前缀优先于包含", () => {
    const hits = searchSessions(entries, "周");
    expect(hits.map((e) => e.session.id)).toEqual(["1", "2"]);
  });

  it("专家名可搜", () => {
    const hits = searchSessions(entries, "财务");
    expect(hits.map((e) => e.session.id)).toEqual(["3"]);
  });

  it("无匹配返回空", () => {
    expect(searchSessions(entries, "不存在的词xyz")).toEqual([]);
  });
});
