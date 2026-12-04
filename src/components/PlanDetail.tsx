import { useMemo } from 'react'
import type { Plan } from '../types'
import { formatCn, parseKey, weekdayCn } from '../lib/dates'
import {
  addDays,
  planDaysDone,
  planDueOnDate,
  planFrequency,
  planLogFor,
  planLongestStreak,
  planPages,
  planPercent,
  planReminderLabel,
  planStatusOn,
  planStreak,
  planSubtitle,
  planWeek,
  planWindowStats,
} from '../lib/plans'
import { collectPlanLogs, planLogStatusLabel, planLogValueLabel } from '../lib/planLogs'
import { FullScreenPanel } from './FullScreenPanel'
import { MoodFace } from './MoodFace'
import { Icon } from './Icon'

function statusClass(status: string) {
  return `is-${status}`
}

function frequencyText(plan: Plan): string {
  if (planFrequency(plan) === 'weekly') return '每周做到'
  if (planFrequency(plan) === 'custom') return `每 ${plan.intervalDays || 2} 天一次`
  return '每天做到'
}

function heatLabel(status: string): string {
  if (status === 'future') return '还没到'
  if (status === 'before') return '计划开始前'
  if (status === 'done' || status === 'partial' || status === 'missed') {
    return planLogStatusLabel(status)
  }
  return '还没记录'
}

export function PlanDetail({
  open,
  plan,
  today,
  onClose,
  onEdit,
  onRecord,
}: {
  open: boolean
  plan: Plan | null
  today: string
  onClose: () => void
  onEdit: (plan: Plan) => void
  onRecord: (plan: Plan, date: string) => void
}) {
  const stats = useMemo(() => (plan ? planWindowStats(plan, today, 28) : null), [plan, today])
  const logs = useMemo(() => (plan ? collectPlanLogs([plan]) : []), [plan])
  const heatmap = useMemo(() => {
    if (!plan) return []
    const date = parseKey(today)
    const weekStart = addDays(today, -date.getDay())
    const start = addDays(weekStart, -7 * 7)
    return Array.from({ length: 56 }, (_, index) => {
      const key = addDays(start, index)
      const status =
        key > today
          ? 'future'
          : key < plan.startDate
            ? 'before'
            : planStatusOn(plan, key)
      return { key, status }
    })
  }, [plan, today])

  if (!plan || !stats) return null

  const week = planWeek(plan, today)
  const todayStatus = planStatusOn(plan, today)
  const todayRecord = planLogFor(plan, today)
  const todayDue = planDueOnDate(plan, today)
  const streak = planStreak(plan, today)
  const bestStreak = planLongestStreak(plan)
  const totalDone = planDaysDone(plan)
  const percent = planPercent(plan, today)
  const unit = plan.kind === 'reading' ? (plan.unit === '章' ? '章' : '页') : plan.unit || '次'
  const numeric = plan.kind === 'reading' || Number(plan.dailyTarget) > 1
  const todayValue = Number(todayRecord?.value ?? plan.logs[today] ?? 0)
  const identity = plan.identity?.trim()
  const why = plan.why?.trim()
  const tradeoff = plan.tradeoff?.trim()
  const hasPurpose = Boolean(identity || why || tradeoff)
  const todayLabel = todayStatus === 'none' && !todayDue ? '今天不用' : planLogStatusLabel(todayStatus)

  return (
    <FullScreenPanel
      open={open}
      onClose={onClose}
      kicker="Metano · 计划"
      title={plan.title}
      className="plan-screen plan-detail-screen"
      action={
        <button
          type="button"
          className="plan-detail-edit"
          onClick={() => onEdit(plan)}
          aria-label="编辑计划"
        >
          <Icon name="edit" size={17} />
        </button>
      }
    >
      <div className="plan-detail-body">
        <section className="plan-detail-hero">
          <div className="plan-detail-hero-top">
            <span className="plan-detail-kicker">{frequencyText(plan)}</span>
            <span className="plan-detail-since">从 {formatCn(plan.startDate)} 开始</span>
          </div>
          <h3>{identity || '把这件事，放到更长的时间里'}</h3>
          <p>{why || '不是今天做得多猛，而是明天还愿意继续。'}</p>
          {tradeoff && (
            <span className="plan-detail-tradeoff">
              <Icon name="left" size={12} />
              愿意少做：{tradeoff}
            </span>
          )}
          <div className="plan-detail-hero-foot">
            <span>{planSubtitle(plan)}</span>
            <span className="plan-detail-hero-rate">近 28 天 {stats.rate}%</span>
          </div>
        </section>

        <section className="plan-detail-today">
          <div className="plan-detail-today-head">
            <div>
              <p>今天 · {formatCn(today)}</p>
              <h3>{todayLabel}</h3>
            </div>
            <span className={`plan-detail-status ${statusClass(todayStatus)}`}>{todayLabel}</span>
          </div>
          <div className="plan-detail-today-main">
            <div className="plan-detail-week" aria-label="近七天完成情况">
              {week.map((day) => (
                <span
                  key={day.key}
                  className={`plan-week-day ${day.done ? 'done' : ''} ${day.partial ? 'partial' : ''} ${
                    day.key === today ? 'today' : ''
                  }`}
                  style={day.done || day.partial ? { background: plan.color } : undefined}
                  title={day.key}
                >
                  {day.label}
                </span>
              ))}
            </div>
            {todayRecord?.note && <p className="plan-detail-today-note">“{todayRecord.note}”</p>}
            <button type="button" className="plan-detail-record" onClick={() => onRecord(plan, today)}>
              {todayStatus === 'none' ? (todayDue ? '记录今天' : '补记今天') : '改一改'}
            </button>
          </div>
          {numeric && (
            <p className="plan-detail-today-value">
              今天 {todayValue} / {plan.dailyTarget} {unit}
            </p>
          )}
        </section>

        <section className="plan-detail-section">
          <div className="plan-detail-section-head">
            <div>
              <h3>长期一致性</h3>
              <p>不是每天都做到才算长期，愿意回来也算。</p>
            </div>
            <span className="plan-detail-section-hint">近 28 天</span>
          </div>
          <div className="plan-detail-metrics">
            <div>
              <b>{stats.rate}%</b>
              <em>长期一致性</em>
            </div>
            <div>
              <b>{streak}</b>
              <em>现在连续</em>
            </div>
            <div>
              <b>{totalDone}</b>
              <em>累计做到</em>
            </div>
          </div>
          <div className="plan-detail-track" aria-hidden="true">
            <span style={{ width: `${stats.rate}%`, background: plan.color }} />
          </div>
          <p className="plan-detail-statline">
            近 28 天应做 {stats.expected} 次 · 做到 {stats.done} 次
            {stats.partial > 0 ? ` · 一部分 ${stats.partial} 次` : ''}
            {stats.missed > 0 ? ` · 没做到 ${stats.missed} 次` : ''}
            {bestStreak > streak ? ` · 最长连续 ${bestStreak} 天` : ''}
          </p>
        </section>

        <section className="plan-detail-section">
          <div className="plan-detail-section-head">
            <div>
              <h3>最近 8 周</h3>
              <p>颜色越实，代表那天越接近做到。点一天可以补记。</p>
            </div>
            <span className="plan-detail-section-hint">8 周</span>
          </div>
          <div className="plan-detail-heatmap" aria-label="最近八周计划完成情况">
            {heatmap.map((day) => {
              const done = day.status === 'done'
              const partial = day.status === 'partial'
              const missed = day.status === 'missed'
              return (
                <button
                  type="button"
                  key={day.key}
                  className={`plan-detail-heat-cell is-${day.status}`}
                  style={
                    done
                      ? { background: plan.color }
                      : partial
                        ? { background: `${plan.color}66` }
                        : undefined
                  }
                  title={`${formatCn(day.key)} ${weekdayCn(day.key)} · ${heatLabel(day.status)}`}
                  disabled={day.status === 'future' || day.status === 'before'}
                  onClick={() => onRecord(plan, day.key)}
                  aria-label={`${formatCn(day.key)} ${
                    missed ? '没做到' : done ? '做到' : partial ? '做了一部分' : '还没记录'
                  }`}
                >
                  {done ? <Icon name="check" size={9} strokeWidth={3} /> : null}
                </button>
              )
            })}
          </div>
          <div className="plan-detail-heat-legend">
            <span>早</span>
            <span className="is-done" style={{ background: plan.color }} />
            <span className="is-partial" style={{ background: `${plan.color}66` }} />
            <span className="is-missed" />
            <span>近</span>
          </div>
        </section>

        <section className="plan-detail-section plan-detail-purpose">
          <div className="plan-detail-section-head">
            <div>
              <h3>为什么坚持</h3>
              <p>动摇的时候，回来看看自己当初为什么开始。</p>
            </div>
            <button type="button" className="plan-detail-purpose-edit" onClick={() => onEdit(plan)}>
              {hasPurpose ? '改一改' : '补上'}
            </button>
          </div>
          {hasPurpose ? (
            <div className="plan-detail-purpose-card">
              {identity && <p className="plan-detail-identity">“{identity}”</p>}
              {why && <p className="plan-detail-why">{why}</p>}
              {tradeoff && (
                <div className="plan-detail-tradeoff-row">
                  <span>愿意少做</span>
                  <b>{tradeoff}</b>
                </div>
              )}
            </div>
          ) : (
            <div className="plan-detail-purpose-empty">
              <p>写一句想成为什么样的人，或者为什么不想再被短期快乐牵着走。</p>
              <button type="button" className="btn-ghost" onClick={() => onEdit(plan)}>
                写下初衷
              </button>
            </div>
          )}
        </section>

        <section className="plan-detail-section">
          <div className="plan-detail-section-head">
            <div>
              <h3>记录</h3>
              <p>像日记一样，写给这一天；点一条可以改。</p>
            </div>
            <span className="plan-detail-section-hint">{logs.length} 条</span>
          </div>
          {logs.length === 0 ? (
            <div className="plan-detail-log-empty">
              <p>还没有记录。今天做完一件，就回来写一句。</p>
            </div>
          ) : (
            <div className="plan-detail-log-list">
              {logs.slice(0, 10).map((item) => (
                <button
                  type="button"
                  className={`plan-detail-log ${statusClass(item.log.status)}`}
                  key={item.id}
                  onClick={() => onRecord(plan, item.date)}
                >
                  <span className="plan-detail-log-date">
                    <b>{formatCn(item.date)}</b>
                    <em>{weekdayCn(item.date)}</em>
                  </span>
                  <span className="plan-detail-log-main">
                    <span className="plan-detail-log-head">
                      <b>{planLogStatusLabel(item.log.status)}</b>
                      {item.log.mood && <MoodFace mood={item.log.mood} size={17} />}
                      {planLogValueLabel(item) && <em>{planLogValueLabel(item)}</em>}
                    </span>
                    {item.log.note && <span className="plan-detail-log-note">“{item.log.note}”</span>}
                  </span>
                  <Icon name="right" size={14} />
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="plan-detail-section plan-detail-meta">
          <div className="plan-detail-meta-row">
            <span>怎么坚持</span>
            <b>{frequencyText(plan)}</b>
          </div>
          <div className="plan-detail-meta-row">
            <span>提醒</span>
            <b>{planReminderLabel(plan)}</b>
          </div>
          <div className="plan-detail-meta-row">
            <span>开始</span>
            <b>{formatCn(plan.startDate)}</b>
          </div>
          {plan.total ? (
            <div className="plan-detail-meta-row">
              <span>总进度</span>
              <b>
                {planPages(plan)} / {plan.total} {unit} · {percent}%
              </b>
            </div>
          ) : null}
        </section>
      </div>
    </FullScreenPanel>
  )
}
