import { describe, expect, it } from "vitest";
import {
  clampRecentHeight,
  parseRecentHeight,
  recentMaxHeight,
} from "./recentHeight";

describe("recentHeight", () => {
  it("clamps to min 120 and max 85dvh", () => {
    expect(clampRecentHeight(50, 1000)).toBe(120);
    expect(clampRecentHeight(500, 1000)).toBe(500);
    expect(clampRecentHeight(2000, 1000)).toBe(850);
    expect(recentMaxHeight(200)).toBe(240);
  });

  it("parses persisted height, invalid falls back to null", () => {
    expect(parseRecentHeight("600", 1000)).toBe(600);
    expect(parseRecentHeight("9999", 1000)).toBe(850);
    expect(parseRecentHeight(null, 1000)).toBeNull();
    expect(parseRecentHeight("", 1000)).toBeNull();
    expect(parseRecentHeight("abc", 1000)).toBeNull();
    expect(parseRecentHeight("-10", 1000)).toBeNull();
  });
});
