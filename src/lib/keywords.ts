import type { Entry } from '../types'

/** 一开始就替用户备好的几个专属词，之后可以在回顾页的「管理」里增删。 */
export const DEFAULT_KEYWORDS = ['长记性', '基金', '健身', '实习', '竞赛', '项目', '跑步', '熬夜']

/** 专属词种子版本：2 起补上「健身」，老用户的词表只补一次，删掉不会自己回来。 */
export const KEYWORDS_SEED_VERSION = 2
export const KEYWORDS_SEED_ADDITIONS = ['健身']

export const MAX_KEYWORDS = 12
export const MAX_KEYWORD_LEN = 10

export function normalizeKeyword(input: string): string {
  return input.replace(/^#+/, '').replace(/\s+/g, '').slice(0, MAX_KEYWORD_LEN)
}

/** 读设置时的兜底：没存过就给默认词；用户主动删空则保持为空。 */
export function normalizeKeywords(list: unknown): string[] {
  if (!Array.isArray(list)) return [...DEFAULT_KEYWORDS]
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of list) {
    if (typeof raw !== 'string') continue
    const word = normalizeKeyword(raw)
    if (!word || seen.has(word)) continue
    seen.add(word)
    out.push(word)
    if (out.length >= MAX_KEYWORDS) break
  }
  return out
}

export function entryHasKeyword(entry: Entry, keyword: string): boolean {
  const word = keyword.trim().toLowerCase()
  if (!word) return false
  const hay = `${entry.text}\n${entry.note || ''}\n${entry.progress || ''}`.toLowerCase()
  return hay.includes(word)
}

export function filterEntriesByKeyword(entries: Entry[], keyword: string): Entry[] {
  if (!keyword) return entries
  return entries.filter((entry) => entryHasKeyword(entry, keyword))
}

export function countKeywords(
  entries: Entry[],
  keywords: string[],
): { word: string; count: number }[] {
  return keywords.map((word) => ({
    word,
    count: entries.reduce((sum, entry) => sum + (entryHasKeyword(entry, word) ? 1 : 0), 0),
  }))
}
