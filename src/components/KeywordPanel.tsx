import { useEffect, useMemo, useState } from 'react'
import type { Entry } from '../types'
import {
  MAX_KEYWORD_LEN,
  MAX_KEYWORDS,
  countKeywords,
  filterEntriesByKeyword,
} from '../lib/keywords'
import { EntryCard } from './EntryCard'
import { FullScreenPanel } from './FullScreenPanel'
import { Icon } from './Icon'
import { Modal } from './Modal'
import { pushBackHandler } from '../lib/backButton'

export function KeywordPanel({
  open,
  keywords,
  entries,
  initialKeyword,
  onClose,
  onOpenEntry,
  onAddKeyword,
  onRemoveKeyword,
}: {
  open: boolean
  keywords: string[]
  entries: Entry[]
  initialKeyword: string
  onClose: () => void
  onOpenEntry: (entry: Entry) => void
  onAddKeyword: (word: string) => Promise<boolean>
  onRemoveKeyword: (word: string) => void
}) {
  const [active, setActive] = useState('')
  const [manageOpen, setManageOpen] = useState(false)
  const [draft, setDraft] = useState('')

  useEffect(() => {
    if (!open) return
    setManageOpen(false)
    setDraft('')
    setActive(
      initialKeyword && keywords.includes(initialKeyword) ? initialKeyword : keywords[0] || '',
    )
    // keywords 变化不重置当前词，交给下面的 effect 兜底
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialKeyword])

  useEffect(() => {
    if (!open) return
    setActive((prev) => (keywords.includes(prev) ? prev : keywords[0] || ''))
  }, [keywords, open])

  useEffect(() => {
    if (!open) return
    return pushBackHandler(() => {
      if (manageOpen) {
        setManageOpen(false)
        return true
      }
      onClose()
      return true
    })
  }, [open, manageOpen, onClose])

  const stats = useMemo(() => countKeywords(entries, keywords), [entries, keywords])
  const countOf = useMemo(() => {
    const map: Record<string, number> = {}
    for (const item of stats) map[item.word] = item.count
    return map
  }, [stats])

  const list = useMemo(() => {
    if (!active) return []
    return filterEntriesByKeyword(entries, active).sort((a, b) => {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1
      return b.createdAt - a.createdAt
    })
  }, [entries, active])

  async function submitDraft() {
    const next = draft.trim()
    if (!next) return
    const added = await onAddKeyword(next)
    if (added) setDraft('')
  }

  return (
    <FullScreenPanel
      open={open}
      onClose={onClose}
      kicker="按专属词翻日记"
      title="专属词"
      className="keyword-screen"
      action={
        <button type="button" className="keyword-manage-btn" onClick={() => setManageOpen(true)}>
          管理
        </button>
      }
    >
      <p className="keyword-lead">
        写日记时顺手落下的词，会自己归到这里。比如写下「长记性」，这一篇就进了长记性的板块。
      </p>

      {keywords.length > 0 ? (
        <div className="keyword-picker">
          {keywords.map((word) => (
            <button
              type="button"
              key={word}
              className={`keyword-pick ${active === word ? 'active' : ''}`}
              onClick={() => setActive(word)}
            >
              {word}
              <em>{countOf[word] || 0}</em>
            </button>
          ))}
        </div>
      ) : (
        <p className="keyword-empty">还没有专属词。点右上角「管理」，先加几个。</p>
      )}

      {active ? (
        <>
          <div className="keyword-result-head">
            <b>「{active}」</b>
            <span>{list.length} 篇 · 日记和复盘都在</span>
          </div>
          {list.length > 0 ? (
            <div className="entry-list keyword-entry-list">
              {list.map((entry) => (
                <EntryCard
                  key={entry.id}
                  entry={entry}
                  compact
                  showTime
                  terms={[active]}
                  onClick={() => onOpenEntry(entry)}
                />
              ))}
            </div>
          ) : (
            <div className="keyword-empty">
              还没有哪一天写到「{active}」。下次写日记带上这个词，就会出现在这里。
            </div>
          )}
        </>
      ) : null}

      <Modal open={manageOpen} onClose={() => setManageOpen(false)}>
        <div className="keyword-manage">
          <h3>管理专属词</h3>
          <p>
            最多 {MAX_KEYWORDS} 个，每个不超过 {MAX_KEYWORD_LEN} 个字。删词只是不再单独归板块，日记原文不动。
          </p>
          <form
            className="keyword-manage-form"
            onSubmit={(event) => {
              event.preventDefault()
              void submitDraft()
            }}
          >
            <input
              value={draft}
              maxLength={MAX_KEYWORD_LEN}
              placeholder="比如「长记性」「基金」"
              onChange={(event) => setDraft(event.target.value)}
              aria-label="新的专属词"
            />
            <button
              type="submit"
              className="keyword-manage-add"
              disabled={!draft.trim() || keywords.length >= MAX_KEYWORDS}
            >
              添加
            </button>
          </form>
          {keywords.length > 0 ? (
            <div className="keyword-manage-list">
              {keywords.map((word) => (
                <span className="keyword-manage-item" key={word}>
                  {word}
                  <em>{countOf[word] || 0}</em>
                  <button
                    type="button"
                    onClick={() => onRemoveKeyword(word)}
                    aria-label={`删除${word}`}
                  >
                    <Icon name="close" size={13} />
                  </button>
                </span>
              ))}
            </div>
          ) : (
            <p className="keyword-manage-empty">现在一个词都没有，上面输入一个就能加。</p>
          )}
          <button type="button" className="btn-ghost" onClick={() => setManageOpen(false)}>
            完成
          </button>
        </div>
      </Modal>
    </FullScreenPanel>
  )
}
