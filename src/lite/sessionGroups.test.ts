import { describe, expect, it } from "vitest";
import { parseGroupsState } from "./sessionGroups";

describe("parseGroupsState", () => {
  it("解析分组与会话元数据", () => {
    const state = parseGroupsState(
      JSON.stringify({
        groups: [{ id: "g1", name: "工作", color: "#0f766e" }],
        sessions: {
          s1: {
            groupId: "g1",
            archived: false,
            agentId: "a1",
            agentName: "专家A",
            title: "周报",
          },
          s2: { groupId: null, archived: true, agentId: "a2" },
        },
      }),
    );
    expect(state.groups).toHaveLength(1);
    expect(state.sessions.s1.groupId).toBe("g1");
    expect(state.sessions.s2.archived).toBe(true);
    expect(state.sessions.s2.title).toBe("");
  });

  it("非法数据回退空状态", () => {
    expect(parseGroupsState(null)).toEqual({ groups: [], sessions: {} });
    expect(parseGroupsState("{bad")).toEqual({ groups: [], sessions: {} });
    expect(parseGroupsState('{"groups":"x","sessions":1}')).toEqual({
      groups: [],
      sessions: {},
    });
  });
});
