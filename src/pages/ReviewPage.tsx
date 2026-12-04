import { useEffect, useState } from 'react'
import type { Entry, Plan, Todo } from '../types'
import { formatCn } from '../lib/dates'
import { MOODS, MOOD_BY_ID } from '../lib/moods'
import { familyMoodOfEntry } from '../lib/moodSense'
import { groupTodos } from '../lib/todos'
import { countKeywords } from '../lib/keywords'
import { planLogsBetween, collectPlanLogs, planLogStatusLabel } from '../lib/planLogs'
import { planStreak, planSubtitle, planWindowStats } from '../lib/plans'
import { sortEntriesBySearchPriority, sortPlanLogsBySearchPriority } from '../lib/search'
import {
  categoryBreakdown,
  countByMood,
  macroBreakdown,
  onThisDay,
  randomEntry,
  sparkDays,
  weeklyReview,
} from '../lib/stats'
import { MoodFace } from '../components/MoodFace'
import { EntryCard } from '../components/EntryCard'
import { PlanLogRow } from '../components/PlanCenter'
import { pushBackHandler } from '../lib/backButton'
import { FullScreenPanel } from '../components/FullScreenPanel'
import { SparkPanel } from '../components/SparkPanel'
import { Icon } from '../components/Icon'

const MACRO_COLORS: Record<string, string> = {
  生活: '#7FC4A2',
  学习: '#8FC3E4',
  '工作/事业': '#F6C84C',
  人际: '#F58F4B',
  其他: '#D8CBB2',
}

function colorOf(name: string) {
  return MACRO_COLORS[name] || '#D8CBB2'
}

export function ReviewPage({
  entries,
  plans,
  todos,
  keywords,
  today,
  onOpenEntry,
  onNewReview,
  onOpenTodos,
  onOpenKeywords,
  onOpenPlans,
}: {
  entries: Entry[]
  plans: Plan[]
  todos: Todo[]
  keywords: string[]
  today: string
  onOpenEntry: (entry: Entry) => void
  onNewReview: () => void
  onOpenTodos: () => void
  onOpenKeywords: () => void
  onOpenPlans: () => void
}) {
  const week = weeklyReview(entries, today)
  const weekDiaries = sortEntriesBySearchPriority(week.entries.filter((entry) => entry.kind !== 'review'))
  const weekReviews = sortEntriesBySearchPriority(week.entries.filter((entry) => entry.kind === 'review'))
  const weekPlanLogs = sortPlanLogsBySearchPriority(planLogsBetween(plans, week.startKey, today))
  const latestPlanLog = weekPlanLogs[0]
  const weekPlanDone = weekPlanLogs.filter((item) => item.log.status === 'done').length
  const longTermPlans = plans
    .map((plan) => ({
      plan,
      stats: planWindowStats(plan, today, 28),
      latest: collectPlanLogs([plan])[0],
      streak: planStreak(plan, today),
    }))
    .sort((a, b) => b.stats.rate - a.stats.rate || b.stats.recorded - a.stats.recorded)
  const memories = onThisDay(entries, today)
  const allMoods = countByMood(entries)
  const moodAdjusted = entries.some((entry) => familyMoodOfEntry(entry) !== entry.mood)
  const sparks = sparkDays(entries)
  const todayHasSpark = sparks.includes(today)
  const [sparkOpen, setSparkOpen] = useState(false)
  const [hubOpen, setHubOpen] = useState(false)

  useEffect(() => {
    if (!hubOpen && !sparkOpen) return
    return pushBackHandler(() => {
      if (sparkOpen) {
        setSparkOpen(false)
        return true
      }
      if (hubOpen) {
        setHubOpen(false)
        return true
      }
      return false
    })
  }, [hubOpen, sparkOpen])
  const total = entries.length
  const buckets = categoryBreakdown(entries)
  const macros = macroBreakdown(buckets)
  const topMood = week.topMood
  const topCategory = week.categories.find((c) => c.name !== '其他')
  const todoGroups = groupTodos(todos, today)
  const openTodos = [...todoGroups.today, ...todoGroups.upcoming, ...todoGroups.anytime]
  const keywordStats = countKeywords(entries, keywords)

  const narrative =
    week.count === 0
      ? '这周还没开始记录。今天写一篇，周末就能看见这一周的样子。'
      : `这周你写下了 ${week.count} 篇${
          topMood ? `，最常出现的心情是「${MOOD_BY_ID[topMood].label}」` : ''
        }${topCategory ? `，注意力主要放在「${topCategory.name}」` : ''}。`

  function handleRandom() {
    const pick = randomEntry(entries, today)
    if (pick) onOpenEntry(pick)
  }

  return (
    <div className="page">
      <header className="page-head review-page-head">
        <div>
          <p className="greeting">把日子翻过来看看</p>
          <h1>回顾</h1>
        </div>
        <div className="review-head-actions">
          <button
            type="button"
            className="review-write review-hub-trigger"
            onClick={() => setHubOpen(true)}
          >
            <Icon name="grid" size={14} />
            火花与计划
          </button>
          <button type="button" className="review-write" onClick={onNewReview}>
            <Icon name="edit" size={14} />
            写复盘
          </button>
        </div>
      </header>

      <section className="review-card">
        <div className="review-top">
          <span className="review-tag">
            <Icon name="sparkle" size={14} /> 本周
          </span>
          <span className="review-range">
            {formatCn(week.startKey)} – {formatCn(today)}
          </span>
        </div>
        <div className="review-big">
          <b>{week.count}</b>
          <span>篇</span>
          <em>{topMood ? `${MOOD_BY_ID[topMood].label}居多` : '还没有记录'}</em>
        </div>
        <p className="review-narrative">{narrative}</p>

        {week.progressEntries.length > 0 && (
          <div className="progress-list">
            <div className="progress-title">
              <Icon name="progress" size={15} /> 你写下的进步
            </div>
            {week.progressEntries.slice(0, 3).map((entry) => (
              <button
                type="button"
                key={entry.id}
                className="progress-item"
                onClick={() => onOpenEntry(entry)}
              >
                <MoodFace mood={entry.mood} size={22} />
                <span>{entry.progress}</span>
              </button>
            ))}
          </div>
        )}
      </section>



      {weekPlanLogs.length > 0 && (
        <section className="section review-entry-section review-plan-section">
          <div className="section-head">
            <div>
              <p className="review-kind-kicker is-plan">每天的计划</p>
              <h2>本周计划</h2>
            </div>
            <button type="button" className="section-hint review-plan-more" onClick={onOpenPlans}>
              {weekPlanLogs.length} 条 · 打开计划本
            </button>
          </div>
          <div className="plan-log-list">
            {weekPlanLogs.slice(0, 4).map((item) => (
              <PlanLogRow item={item} key={item.id} />
            ))}
          </div>
        </section>
      )}

      {weekDiaries.length > 0 && (
        <section className="section review-entry-section">
          <div className="section-head">
            <div>
              <p className="review-kind-kicker">日记</p>
              <h2>本周日记</h2>
            </div>
            <span className="section-hint">{weekDiaries.length} 篇 · 点开看原文</span>
          </div>
          <div className="entry-list">
            {weekDiaries.map((entry) => (
              <EntryCard
                key={entry.id}
                entry={entry}
                showTime
                compact
                onClick={() => onOpenEntry(entry)}
              />
            ))}
          </div>
        </section>
      )}

      {weekReviews.length > 0 && (
        <section className="section review-entry-section">
          <div className="section-head">
            <div>
              <p className="review-kind-kicker is-review">复盘</p>
              <h2>本周复盘</h2>
            </div>
            <span className="section-hint">{weekReviews.length} 篇 · 单独收着</span>
          </div>
          <div className="entry-list review-entry-list">
            {weekReviews.map((entry) => (
              <EntryCard
                key={entry.id}
                entry={entry}
                showTime
                compact
                onClick={() => onOpenEntry(entry)}
              />
            ))}
          </div>
        </section>
      )}

      {memories.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h2>往年今日</h2>
            <span className="section-hint">同一日期，不同年份</span>
          </div>
          {memories.map((entry) => (
            <EntryCard key={entry.id} entry={entry} onClick={() => onOpenEntry(entry)} compact />
          ))}
        </section>
      )}

      <button type="button" className="random-card" onClick={handleRandom} disabled={entries.length === 0}>
        <div className="random-icon">
          <Icon name="shuffle" size={26} />
        </div>
        <div>
          <h3>随机翻开一页</h3>
          <p>{entries.length > 0 ? '看看过去的某一天，你在想什么' : '等第一篇日记出现'}</p>
        </div>
        <Icon name="right" size={20} />
      </button>

      {total > 0 && macros.length > 0 && (
        <section className="section category-section">
          <div className="section-head">
            <h2>分类分布</h2>
            <span className="section-hint">生活 / 学习 / 工作 / 人际 / 其他</span>
          </div>

          <div className="category-overview">
            <div className="category-stack" aria-hidden="true">
              {macros.map((macro) => (
                <span
                  key={macro.name}
                  style={{ flexGrow: macro.count, background: colorOf(macro.name) }}
                />
              ))}
            </div>

            <div className="category-list">
              {macros.map((macro) => (
                <article className="category-block" key={macro.name}>
                  <div className="category-block-head">
                    <span
                      className="category-swatch"
                      style={{ background: colorOf(macro.name) }}
                    />
                    <h3>{macro.name}</h3>
                    <span className="category-count">{macro.count} 篇</span>
                    <span className="category-percent">{macro.percent}%</span>
                  </div>

                  <div className="category-track">
                    <div
                      className="category-fill"
                      style={{
                        width: `${macro.percent}%`,
                        background: colorOf(macro.name),
                      }}
                    />
                  </div>

                  <div className="category-subs">
                    {macro.subs.map((sub) => (
                      <span
                        key={sub.name}
                        className={`sub-chip ${sub.name === '未细分' ? 'sub-chip-muted' : ''}`}
                      >
                        {sub.name}
                        <em>{sub.count}</em>
                      </span>
                    ))}
                  </div>

                  {macro.keywords.length > 0 && (
                    <div className="category-words">
                      <span className="category-words-label">写到的词</span>
                      {macro.keywords.slice(0, 5).map((word) => (
                        <span key={word.word} className="cat-word">
                          {word.word}
                        </span>
                      ))}
                    </div>
                  )}
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {total > 0 && (
        <section className="section">
          <div className="section-head">
            <h2>心情分布</h2>
            <span className="section-hint">共 {total} 篇</span>
          </div>
          {moodAdjusted && (
            <p className="mood-bars-note">
              扩展表情和文字里的情绪，已经自动归到下面 8 类。
            </p>
          )}
          <div className="mood-bars">
            {MOODS.map((mood) => {
              const count = allMoods[mood.id] || 0
              const percent = total > 0 ? Math.round((count / total) * 100) : 0
              return (
                <div className="bar-row" key={mood.id}>
                  <MoodFace mood={mood.id} size={26} />
                  <span className="bar-label">{mood.label}</span>
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{ width: `${percent}%`, background: mood.color }}
                    />
                  </div>
                  <span className="bar-count">{count}</span>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {total === 0 && (
        <div className="empty-state">
          <MoodFace mood="happy" size={64} />
          <p>回忆还空着，去写今天的第一笔吧。</p>
        </div>
      )}

      <FullScreenPanel
        open={hubOpen}
        onClose={() => setHubOpen(false)}
        kicker="Metano · 回顾"
        title="火花与计划"
        className="review-hub-screen"
      >
        <div className="review-shortcut-list">
          <button type="button" className="review-shortcut" onClick={() => setSparkOpen(true)}>
            <span className="review-shortcut-icon is-spark">
              <Icon name="flame" size={17} />
            </span>
            <span className="review-shortcut-main">
              <b>火花记录</b>
              <em>
                {sparks.length} 个 · {todayHasSpark ? '今天已记下' : '今天还没记'}
              </em>
            </span>
            <span className="review-shortcut-num">{sparks.length}</span>
            <Icon name="right" size={16} />
          </button>

          <button
            type="button"
            className="review-shortcut"
            onClick={() => {
              setHubOpen(false)
              onOpenPlans()
            }}
          >
            <span className="review-shortcut-icon is-plan">
              <Icon name="book" size={16} />
            </span>
            <span className="review-shortcut-main">
              <b>计划记录</b>
              <em>
                {weekPlanLogs.length > 0 && latestPlanLog
                  ? `${weekPlanLogs.length} 条 · ${weekPlanDone} 个做到 · ${latestPlanLog.plan.title}：${
                      latestPlanLog.log.note || planLogStatusLabel(latestPlanLog.log.status)
                    }`
                  : '今天做完一件，就可以像日记一样写一句'}
              </em>
            </span>
            <span className="review-shortcut-num">{weekPlanLogs.length}</span>
            <Icon name="right" size={16} />
          </button>

          <button type="button" className="review-shortcut" onClick={onOpenTodos}>
            <span className="review-shortcut-icon is-todo">
              <Icon name="check" size={16} />
            </span>
            <span className="review-shortcut-main">
              <b>待办</b>
              <em>
                {openTodos.length > 0
                  ? `${openTodos.length} 件未完成 · 今天 ${todoGroups.today.length}`
                  : '眼下没有挂着的事'}
              </em>
            </span>
            <span className="review-shortcut-num">{openTodos.length}</span>
            <Icon name="right" size={16} />
          </button>

          {keywordStats.length > 0 && (
            <button type="button" className="review-shortcut" onClick={onOpenKeywords}>
              <span className="review-shortcut-icon is-keyword">
                <Icon name="hash" size={16} />
              </span>
              <span className="review-shortcut-main">
                <b>专属词</b>
                <em>
                  {keywordStats.length} 个词
                  {keywordStats[0] ? ` · ${keywordStats[0].word} ${keywordStats[0].count}` : ''}
                </em>
              </span>
              <span className="review-shortcut-num">{keywordStats.length}</span>
              <Icon name="right" size={16} />
            </button>
          )}
        </div>

        {longTermPlans.length > 0 && (
          <section className="section review-longterm-section">
            <div className="section-head">
              <div>
                <p className="review-kind-kicker is-plan">长期主义</p>
                <h2>这周还在坚持的事</h2>
              </div>
              <button
                type="button"
                className="section-hint review-plan-more"
                onClick={() => {
                  setHubOpen(false)
                  onOpenPlans()
                }}
              >
                近 28 天 · 打开计划本
              </button>
            </div>
            <div className="review-longterm-list">
              {longTermPlans.slice(0, 3).map(({ plan, stats, latest, streak }) => (
                <button
                  type="button"
                  className="review-longterm-card"
                  key={plan.id}
                  onClick={() => {
                    setHubOpen(false)
                    onOpenPlans()
                  }}
                >
                  <span className="review-longterm-dot" style={{ background: plan.color }} />
                  <span className="review-longterm-main">
                    <b>{plan.title}</b>
                    <em>{latest?.log.note || plan.why || planSubtitle(plan)}</em>
                  </span>
                  <span className="review-longterm-stat">
                    <b>{stats.rate}%</b>
                    <em>近 28 天 · 连续 {streak} 天</em>
                  </span>
                  <Icon name="right" size={15} />
                </button>
              ))}
            </div>
          </section>
        )}
      </FullScreenPanel>

      <SparkPanel
        entries={entries}
        today={today}
        open={sparkOpen}
        onClose={() => setSparkOpen(false)}
      />
    </div>
  )
}
