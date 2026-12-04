import { useEffect, useMemo, useRef, useState } from 'react'
import type { Entry, MoodId, Plan, Todo } from '../types'
import { MOODS } from '../lib/moods'
import { L1_NAMES } from '../lib/classify'
import {
  compareSearchRank,
  entryRank,
  expandTerms,
  planLogRank,
  searchEntries,
  searchPlanLogs,
  searchTodos,
  todoRank,
  type SearchMedia,
  type SearchRank,
} from '../lib/search'
import { countKeywords, filterEntriesByKeyword } from '../lib/keywords'
import { formatCn, weekdayCn } from '../lib/dates'
import { pushBackHandler } from '../lib/backButton'
import { planStreak, planWindowStats } from '../lib/plans'
import { planLogStatusLabel, planLogValueLabel, type PlanLogItem } from '../lib/planLogs'
import { MoodFace } from '../components/MoodFace'
import { EntryCard } from '../components/EntryCard'
import { FullScreenPanel } from '../components/FullScreenPanel'
import { TodoRow } from '../components/TodoPanel'
import { Icon } from '../components/Icon'

const MEDIA_FILTERS: { id: SearchMedia; label: string; icon: string }[] = [
  { id: 'all', label: '全部形态', icon: 'list' },
  { id: 'audio', label: '语音', icon: 'mic' },
  { id: 'place', label: '定位', icon: 'pin' },
  { id: 'photo', label: '图片', icon: 'image' },
  { id: 'text', label: '纯文字', icon: 'edit' },
]

type SearchFeedItem =
  | { kind: 'diary'; rank: SearchRank; entry: Entry }
  | { kind: 'review'; rank: SearchRank; entry: Entry }
  | { kind: 'plan'; rank: SearchRank; item: PlanLogItem }
  | { kind: 'todo'; rank: SearchRank; todo: Todo }

type SearchFilterState = {
  mood: MoodId | 'all'
  l1: string
  dateFrom: string
  dateTo: string
  keyword: string
  media: SearchMedia
}

function PlanSearchCard({ item, onOpen }: { item: PlanLogItem; onOpen: () => void }) {
  const value = planLogValueLabel(item)
  const streak = planStreak(item.plan, item.date)
  const windowStats = planWindowStats(item.plan, item.date, 28)
  return (
    <button
      type="button"
      className={`search-plan-card is-${item.log.status}`}
      onClick={onOpen}
    >
      <span className="search-plan-head">
        <span className="search-plan-dot" style={{ background: item.plan.color }} />
        <b>{item.plan.title}</b>
        <em>{planLogStatusLabel(item.log.status)}</em>
      </span>
      {item.log.note && <span className="search-plan-note">“{item.log.note}”</span>}
      <span className="search-plan-foot">
        <span>
          {formatCn(item.date)} · {weekdayCn(item.date)}
        </span>
        {item.log.mood && <MoodFace mood={item.log.mood} size={17} />}
        {value && <span>{value}</span>}
      </span>
      <span className="search-plan-longterm">
        连续 {streak} 天 · 近 28 天 {windowStats.rate}%
      </span>
    </button>
  )
}

export function SearchPage({
  entries,
  plans,
  todos,
  keywords,
  today,
  onOpenEntry,
  onOpenTodo,
  onToggleTodo,
  onOpenPlans,
}: {
  entries: Entry[]
  plans: Plan[]
  todos: Todo[]
  keywords: string[]
  today: string
  onOpenEntry: (entry: Entry) => void
  onOpenTodo: (id: string) => void
  onToggleTodo: (id: string) => void
  onOpenPlans: () => void
}) {
  const [query, setQuery] = useState('')
  const [mood, setMood] = useState<MoodId | 'all'>('all')
  const [l1, setL1] = useState<string>('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [keyword, setKeyword] = useState('')
  const [media, setMedia] = useState<SearchMedia>('all')
  const [filterOpen, setFilterOpen] = useState(false)
  const filterSnapshot = useRef<SearchFilterState | null>(null)

  function openFilters() {
    filterSnapshot.current = { mood, l1, dateFrom, dateTo, keyword, media }
    setFilterOpen(true)
  }

  function closeFilters(apply: boolean) {
    const previous = filterSnapshot.current
    if (!apply && previous) {
      setMood(previous.mood)
      setL1(previous.l1)
      setDateFrom(previous.dateFrom)
      setDateTo(previous.dateTo)
      setKeyword(previous.keyword)
      setMedia(previous.media)
    }
    filterSnapshot.current = null
    setFilterOpen(false)
  }

  useEffect(() => {
    if (!filterOpen) return
    return pushBackHandler(() => {
      closeFilters(false)
      return true
    })
  }, [filterOpen])

  const terms = useMemo(() => expandTerms(query), [query])
  const highlightTerms = useMemo(
    () => (keyword ? [...new Set([...terms, keyword])] : terms),
    [terms, keyword],
  )
  const keywordCounts = useMemo(() => countKeywords(entries, keywords), [entries, keywords])
  const diaryResults = useMemo(
    () =>
      filterEntriesByKeyword(
        searchEntries(
          entries.filter((entry) => entry.kind !== 'review'),
          query,
          { mood, l1, keyword, dateFrom, dateTo, media },
        ),
        keyword,
      ),
    [entries, query, mood, l1, keyword, dateFrom, dateTo, media],
  )
  const reviewResults = useMemo(
    () =>
      filterEntriesByKeyword(
        searchEntries(
          entries.filter((entry) => entry.kind === 'review'),
          query,
          { mood, l1, keyword, dateFrom, dateTo, media },
        ),
        keyword,
      ),
    [entries, query, mood, l1, keyword, dateFrom, dateTo, media],
  )
  const planResults = useMemo(
    () => searchPlanLogs(plans, query, { mood, keyword, dateFrom, dateTo, media }),
    [plans, query, mood, keyword, dateFrom, dateTo, media],
  )
  const todoResults = useMemo(
    () =>
      mood === 'all' && l1 === 'all' && !keyword && (media === 'all' || media === 'text')
        ? searchTodos(todos, query, { dateFrom, dateTo, media })
        : [],
    [todos, query, mood, l1, keyword, dateFrom, dateTo, media],
  )
  const totalResults =
    diaryResults.length + reviewResults.length + planResults.length + todoResults.length

  const filtering =
    Boolean(query.trim()) ||
    mood !== 'all' ||
    l1 !== 'all' ||
    Boolean(dateFrom) ||
    Boolean(dateTo) ||
    Boolean(keyword) ||
    media !== 'all'

  const filterCount =
    (mood !== 'all' ? 1 : 0) +
    (l1 !== 'all' ? 1 : 0) +
    (keyword ? 1 : 0) +
    (dateFrom || dateTo ? 1 : 0) +
    (media !== 'all' ? 1 : 0)

  function clearFilters() {
    setMood('all')
    setL1('all')
    setDateFrom('')
    setDateTo('')
    setKeyword('')
    setMedia('all')
  }

  const feed = useMemo<SearchFeedItem[]>(() => {
    const items: SearchFeedItem[] = []
    for (const entry of diaryResults) {
      const rank = entryRank(entry, query, { mood, l1, keyword, dateFrom, dateTo, media })
      if (rank) items.push({ kind: 'diary', rank, entry })
    }
    for (const item of planResults) {
      const rank = planLogRank(item, query, { mood, keyword, dateFrom, dateTo, media })
      if (rank) items.push({ kind: 'plan', rank, item })
    }
    for (const entry of reviewResults) {
      const rank = entryRank(entry, query, { mood, l1, keyword, dateFrom, dateTo, media })
      if (rank) items.push({ kind: 'review', rank, entry })
    }
    for (const todo of todoResults) {
      const rank = todoRank(todo, query, { dateFrom, dateTo, media })
      if (rank) items.push({ kind: 'todo', rank, todo })
    }
    return items.sort((a, b) => compareSearchRank(a.rank, b.rank))
  }, [diaryResults, planResults, reviewResults, todoResults, query, mood, l1, keyword, dateFrom, dateTo, media])

  const filterFields = (
    <>
      <div className="search-priority-strip" aria-label="搜索排序优先级">
        <span>优先级</span>
        <b>心情</b>
        <i>›</i>
        <b>专属词</b>
        <i>›</i>
        <b>时间</b>
        <i>›</i>
        <b>内容形态</b>
      </div>

      <div className="filter-block">
        <div className="search-filter-label">1 · 心情</div>
        <div className="filter-row">
          <button
            type="button"
            className={`chip ${mood === 'all' ? 'active' : ''}`}
            onClick={() => setMood('all')}
          >
            全部心情
          </button>
          {MOODS.map((m) => (
            <button
              type="button"
              key={m.id}
              className={`chip mood-chip ${mood === m.id ? 'active' : ''}`}
              onClick={() => setMood(mood === m.id ? 'all' : m.id)}
            >
              <MoodFace mood={m.id} size={20} />
              {m.label}
            </button>
          ))}
        </div>

        {keywords.length > 0 && (
          <div className="search-keyword-block">
            <div className="search-keyword-head">
              <span>2 · 专属词 / 事件</span>
              <em>{keyword ? `正在看「${keyword}」` : '看书、基金、锻炼、自律也可以直接搜'}</em>
            </div>
            <div className="filter-row search-keyword-row">
              {keywordCounts.map(({ word, count }) => (
                <button
                  type="button"
                  key={word}
                  className={`chip keyword-chip ${keyword === word ? 'active' : ''}`}
                  onClick={() => setKeyword(keyword === word ? '' : word)}
                >
                  {word}
                  <em>{count}</em>
                </button>
              ))}
              {keyword && (
                <button type="button" className="chip keyword-clear" onClick={() => setKeyword('')}>
                  取消
                </button>
              )}
            </div>
          </div>
        )}

        <div className="filter-row filter-date-row">
          <span className="filter-label">3 · 时间</span>
          <label className="date-filter">
            <span>从</span>
            <input
              type="date"
              value={dateFrom}
              max={dateTo || undefined}
              onChange={(e) => setDateFrom(e.target.value)}
              aria-label="起始日期"
            />
          </label>
          <span className="date-filter-dash">至</span>
          <label className="date-filter">
            <span>到</span>
            <input
              type="date"
              value={dateTo}
              min={dateFrom || undefined}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label="结束日期"
            />
          </label>
          {(dateFrom || dateTo) && (
            <button
              type="button"
              className="chip date-clear"
              onClick={() => {
                setDateFrom('')
                setDateTo('')
              }}
            >
              清除日期
            </button>
          )}
        </div>

        <div className="filter-row search-media-row">
          <span className="filter-label">4 · 内容形态</span>
          {MEDIA_FILTERS.map((item) => (
            <button
              type="button"
              key={item.id}
              className={`chip media-chip ${media === item.id ? 'active' : ''}`}
              onClick={() => setMedia(item.id)}
            >
              <Icon name={item.icon} size={13} />
              {item.label}
            </button>
          ))}
        </div>

        <div className="filter-row search-category-row">
          <span className="filter-label">分类</span>
          <button
            type="button"
            className={`chip ${l1 === 'all' ? 'active' : ''}`}
            onClick={() => setL1('all')}
          >
            全部分类
          </button>
          {L1_NAMES.map((name) => (
            <button
              type="button"
              key={name}
              className={`chip ${l1 === name ? 'active' : ''}`}
              onClick={() => setL1(l1 === name ? 'all' : name)}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
    </>
  )

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="greeting">找一句话，或者找那一天</p>
          <h1>搜索</h1>
        </div>
      </header>

      <div className="search-bar search-bar-filterable">
        <Icon name="search" size={20} />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜关键词，比如「看书」「基金」"
          aria-label="搜索日记、复盘、计划记录和待办"
        />
        {query && (
          <button type="button" className="icon-btn small" onClick={() => setQuery('')} aria-label="清空">
            <Icon name="close" size={16} />
          </button>
        )}
        <button
          type="button"
          className={`search-filter-trigger ${filterCount > 0 ? 'is-active' : ''}`}
          onClick={openFilters}
          aria-label="打开筛选"
        >
          <Icon name="sliders" size={15} />
          <span>筛选</span>
          {filterCount > 0 && <em>{filterCount}</em>}
        </button>
      </div>
      {query.trim() && terms.some((t) => t !== query.trim().toLowerCase()) && (
        <p className="search-synonym">
          已自动包含近义词：
          {terms.filter((t) => t !== query.trim().toLowerCase()).join('、')}
        </p>
      )}
      {filterCount > 0 && (
        <div className="search-active-summary">
          <button type="button" onClick={openFilters}>
            已筛选 {filterCount} 项
          </button>
          <span>·</span>
          <button type="button" onClick={clearFilters}>
            清除
          </button>
        </div>
      )}

      <div className="search-count">
        {filtering ? '找到' : '全部记录'} <b>{diaryResults.length}</b> 篇日记
        {reviewResults.length > 0 && (
          <>
            {' '}· <b>{reviewResults.length}</b> 篇复盘
          </>
        )}
        {planResults.length > 0 && (
          <>
            {' '}· <b>{planResults.length}</b> 条计划记录
          </>
        )}
        {todoResults.length > 0 && (
          <>
            {' '}· <b>{todoResults.length}</b> 件待办
          </>
        )}
      </div>

      {totalResults > 0 ? (
        filtering ? (
          <div className="search-feed">
            {feed.map((item) => {
              if (item.kind === 'plan') {
                return (
                  <div className="search-feed-item" key={`plan-${item.item.id}`}>
                    <span className="search-result-kind is-plan">计划记录</span>
                    <PlanSearchCard item={item.item} onOpen={onOpenPlans} />
                  </div>
                )
              }
              if (item.kind === 'todo') {
                return (
                  <div className="search-feed-item" key={`todo-${item.todo.id}`}>
                    <span className="search-result-kind is-todo">待办</span>
                    <div className="search-todo-list">
                      <TodoRow
                        todo={item.todo}
                        today={today}
                        onOpen={(todo) => onOpenTodo(todo.id)}
                        onToggle={onToggleTodo}
                      />
                    </div>
                  </div>
                )
              }
              return (
                <div className="search-feed-item" key={`${item.kind}-${item.entry.id}`}>
                  <span className={`search-result-kind is-${item.kind}`}>
                    {item.kind === 'review' ? '复盘' : '日记'}
                  </span>
                  <EntryCard
                    entry={item.entry}
                    terms={highlightTerms}
                    onClick={() => onOpenEntry(item.entry)}
                  />
                </div>
              )
            })}
          </div>
        ) : (
          <>
          {diaryResults.length > 0 && (
            <section className="section search-kind-section">
              <div className="section-head search-kind-head">
                <h2>日记</h2>
                <span className="section-hint">{diaryResults.length} 篇 · 点开看原文</span>
              </div>
              <div className="entry-list">
                {diaryResults.map((entry) => (
                  <EntryCard
                    key={entry.id}
                    entry={entry}
                    terms={highlightTerms}
                    onClick={() => onOpenEntry(entry)}
                  />
                ))}
              </div>
            </section>
          )}

          {planResults.length > 0 && (
            <section className="section search-kind-section search-plan-section">
              <div className="section-head search-kind-head">
                <div>
                  <p className="review-kind-kicker is-plan">每天的计划</p>
                  <h2>计划记录</h2>
                </div>
                <span className="section-hint">{planResults.length} 条 · 和日记一起找得到</span>
              </div>
              <div className="search-plan-list">
                {planResults.map((item) => (
                  <PlanSearchCard item={item} key={item.id} onOpen={onOpenPlans} />
                ))}
              </div>
            </section>
          )}

          {reviewResults.length > 0 && (
            <section className="section search-kind-section">
              <div className="section-head search-kind-head">
                <h2>复盘</h2>
                <span className="section-hint">{reviewResults.length} 篇 · 单独收着</span>
              </div>
              <div className="entry-list review-entry-list">
                {reviewResults.map((entry) => (
                  <EntryCard
                    key={entry.id}
                    entry={entry}
                    terms={highlightTerms}
                    onClick={() => onOpenEntry(entry)}
                  />
                ))}
              </div>
            </section>
          )}

          {todoResults.length > 0 && (
            <section className="section search-kind-section search-todo-section">
              <div className="section-head search-kind-head">
                <div>
                  <p className="review-kind-kicker is-todo">要办的事</p>
                  <h2>待办</h2>
                </div>
                <span className="section-hint">{todoResults.length} 件 · 点开可以改</span>
              </div>
              <div className="search-todo-list">
                {todoResults.map((todo) => (
                  <TodoRow
                    key={todo.id}
                    todo={todo}
                    today={today}
                    onOpen={(item) => onOpenTodo(item.id)}
                    onToggle={onToggleTodo}
                  />
                ))}
              </div>
            </section>
          )}
          </>
        )
      ) : (
        <div className="empty-state">
          <MoodFace mood="neutral" size={64} />
          <p>没找到。换个词，或者少选一个筛选条件。</p>
          {filtering && (
            <button
              type="button"
              className="btn-ghost"
              onClick={() => {
                setQuery('')
                setMood('all')
                setL1('all')
                setDateFrom('')
                setDateTo('')
                setKeyword('')
                setMedia('all')
              }}
            >
              清除筛选
            </button>
          )}
        </div>
      )}

      <FullScreenPanel
        open={filterOpen}
        onClose={() => closeFilters(false)}
        kicker="Metano · 搜索"
        title="筛选"
        className="search-filter-screen"
        action={
          <button
            type="button"
            className="search-filter-reset"
            onClick={clearFilters}
            disabled={filterCount === 0}
          >
            重置
          </button>
        }
      >
        <div className="search-filter-body">
          {filterFields}
          <div className="search-filter-apply">
            <button type="button" className="btn-primary" onClick={() => closeFilters(true)}>
              查看 {totalResults} 条结果
            </button>
          </div>
        </div>
      </FullScreenPanel>
    </div>
  )
}
