/**
 * Octop Lite 增强：标题检索匹配（拼音全拼/首字母 + 模糊 + 相关性排序）。
 * 拼音转换用 tiny-pinyin（dist 约 36KB，无依赖），仅搜索面板引用。
 */
import TinyPinyin from "tiny-pinyin";
import type { CrossExpertSession } from "./crossExpertSessions";

const pinyinCache = new Map<string, { full: string; initials: string }>();

export function pinyinForms(text: string): { full: string; initials: string } {
  const hit = pinyinCache.get(text);
  if (hit) return hit;
  let full = "";
  let initials = "";
  try {
    for (const part of TinyPinyin.parse(text)) {
      if (part.type === 2) {
        // 汉字：target 为拼音
        const py = part.target.toLowerCase();
        full += py;
        initials += py.charAt(0);
      } else {
        const raw = part.source.toLowerCase();
        full += raw;
        initials += raw.replace(/[^a-z0-9]/g, "");
      }
    }
  } catch {
    full = text.toLowerCase();
    initials = full;
  }
  const forms = { full, initials };
  if (pinyinCache.size > 2000) pinyinCache.clear();
  pinyinCache.set(text, forms);
  return forms;
}

/** 子序列模糊匹配：query 字符按序出现在 text 中。 */
export function isSubsequence(query: string, text: string): boolean {
  let i = 0;
  for (const ch of text) {
    if (ch === query[i]) i += 1;
    if (i === query.length) return true;
  }
  return query.length === 0;
}

/**
 * 相关性打分（越高越靠前），-1 表示不匹配。
 * 标题前缀 > 标题包含 > 拼音首字母前缀 > 拼音包含 > 模糊子序列 > 专家名；
 * 置顶与最近活跃加权。
 */
export function scoreEntry(entry: CrossExpertSession, query: string): number {
  const q = query.trim().toLowerCase().replace(/\s+/g, "");
  if (!q) return 0;
  const title = entry.session.name.toLowerCase();
  const agent = entry.agentName.toLowerCase();
  const { full, initials } = pinyinForms(entry.session.name);
  const agentPy = pinyinForms(entry.agentName);

  let score = -1;
  if (title.startsWith(q)) score = 100;
  else if (title.includes(q)) score = 80;
  else if (initials.startsWith(q)) score = 70;
  else if (full.includes(q)) score = 60;
  else if (initials.includes(q)) score = 55;
  else if (agent.includes(q) || agentPy.initials.startsWith(q)) score = 40;
  else if (isSubsequence(q, title) || isSubsequence(q, initials)) score = 30;
  if (score < 0) return -1;

  if (entry.session.pinned) score += 5;
  const updated = entry.session.updatedAt
    ? Date.parse(entry.session.updatedAt)
    : 0;
  if (updated > 0) {
    const ageDays = (Date.now() - updated) / 864e5;
    score += Math.max(0, 5 - ageDays); // 近 5 天内活跃加权递减
  }
  return score;
}

export function searchSessions(
  entries: CrossExpertSession[],
  query: string,
): CrossExpertSession[] {
  if (!query.trim()) return entries;
  return entries
    .map((entry) => ({ entry, score: scoreEntry(entry, query) }))
    .filter((x) => x.score >= 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.entry);
}
