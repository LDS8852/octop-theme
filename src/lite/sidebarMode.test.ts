import { describe, expect, it } from "vitest";
import {
  DEFAULT_SIDEBAR_MODE,
  parseSidebarMode,
  serializeSidebarMode,
} from "./sidebarMode";

describe("sidebarMode", () => {
  it("默认记录模式", () => {
    expect(DEFAULT_SIDEBAR_MODE).toBe("records");
  });

  it("合法值原样解析", () => {
    expect(parseSidebarMode("records")).toBe("records");
    expect(parseSidebarMode("experts")).toBe("experts");
  });

  it("未设置/非法值回落默认记录模式", () => {
    expect(parseSidebarMode(null)).toBe("records");
    expect(parseSidebarMode(undefined)).toBe("records");
    expect(parseSidebarMode("")).toBe("records");
    expect(parseSidebarMode("RECORDS")).toBe("records");
    expect(parseSidebarMode("hidden")).toBe("records");
  });

  it("序列化往返一致", () => {
    expect(parseSidebarMode(serializeSidebarMode("records"))).toBe("records");
    expect(parseSidebarMode(serializeSidebarMode("experts"))).toBe("experts");
  });
});
