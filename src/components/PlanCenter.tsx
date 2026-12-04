import { useMemo, useState } from 'react'
import type { Plan, PlanLogStatus } from '../types'
import { formatCn, weekdayCn } from '../lib/dates'
import {
  planDoneOn,
  planDueOnDate,
  planLogFor,
  planStatusOn,
  planStreak,
  planSubtitle,
  planWeekCount,
  planWindowStats,
} from '../lib/plans'
import {
  collectPlanLogs,
  planLogStatusLabel,
  planLogValueLabel,
  type PlanLogItem,
} from '../lib/planLogs'
import { FullScreenPanel } from './FullScreenPanel'
import { MoodFace } from './MoodFace'
import { Icon } from './Icon'

type LogFilter = 'all' | PlanLogStatus

const LOG_FILTERS: { id: LogFilter; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'done', label: '做到' },
  { id: 'partial', label: '一部分' },
  { id: 'missed', label: '没做到' },
]

function statusClass(status: PlanLogStatus | 'none') {
  return `is-${status}`
}

export function PlanLogRow({ item }: { item: PlanLogItem }) {
  const value = planLogValueLabel(item)
  return (
    <article className={`plan-log-row ${statusClass(item.log.status)}`}>
      <div className="plan-log-date">
        <b>{formatCn(item.date)}</b>
        <span>{weekdayCn(item.date)}</span>
      </div>
      <div className="plan-log-main">
        <div className="plan-log-head">
          <span className="plan-log-dot" style={{ background: item.plan.color }} />
          <h4>{item.plan.title}</h4>
          <em className={`plan-log-status ${statusClass(item.log.status)}`}>
            {planLogStatusLabel(item.log.status)}
          </em>
        </div>
        {item.log.note && <p className="plan-log-note">“{item.log.note}”</p>}
        <div className="plan-log-foot">
          {item.log.mood && <MoodFace mood={item.log.mood} size={18} />}
          {value && <span>{value}</span>}
          {!item.log.note && <span className="plan-log-quiet">这天只记了状态</span>}
        </div>
      </div>
    </article>
  )
}

export function PlanCenter({
  open,
  plans,
  today,
  onClose,
  onNew,
  onOpenDetail,
  onEdit,
  onRecord,
}: {
  open: boolean
  plans: Plan[]
  today: string
  onClose: () => void
  onNew: () => void
  onOpenDetail: (plan: Plan) => void
  onEdit: (plan: Plan) => void
  onRecord: (plan: Plan, date: string) => void
}) {
  const [logFilter, setLogFilter] = useState<LogFilter>('all')

  const logs = useMemo(() => collectPlanLogs(plans), [plans])
  const filteredLogs = useMemo(
    () => (logFilter === 'all' ? logs : logs.filter((item) => item.log.status === logFilter)),
    [logs, logFilter],
  )
  const doneCount = plans.filter((plan) => planDoneOn(plan, today)).length
  const partialCount = plans.filter((plan) => planStatusOn(plan, today) === 'partial').length
  const missedCount = plans.filter((plan) => planStatusOn(plan, today) === 'missed').length
  const percent = plans.length > 0 ? Math.round(((doneCount + partialCount * 0.5) / plans.length) * 100) : 0
  const todayRecordCount = plans.filter((plan) => Boolean(planLogFor(plan, today))).length

  return (
    <FullScreenPanel
      open={open}
      onClose={onClose}
      kicker="Metano · 计划"
      title="计划本"
      className="plan-screen"
      action={
        <button type="button" className="plan-center-add" onClick={onNew} aria-label="新建计划">
          <Icon name="plus" size={20} />
        </button>
      }
    >
      <section className="plan-center-hero">
        <div className="plan-center-hero-copy">
          <p className="plan-center-date">今天 · {formatCn(today)}</p>
          <h3>把想做的事，写进今天</h3>
          <p>
            {plans.length === 0
              ? '先放进来一个想坚持的计划，从今天开始记。'
              : `${doneCount} 个做到${partialCount > 0 ? ` · ${partialCount} 个做了一部分` : ''}${
                  missedCount > 0 ? ` · ${missedCount} 个没做到` : ''
                }`}
          </p>
        </div>
        <div
          className="plan-center-ring"
          style={{ background: `conic-gradient(#f2c94c ${percent}%, rgba(133, 124, 107, 0.16) 0)` }}
          aria-label={`今天完成度 ${percent}%`}
        >
          <span>
            <b>{percent}%</b>
            <em>今天</em>
          </span>
        </div>
      </section>

      <section className="plan-center-block">
        <div className="plan-center-block-head">
          <div>
            <h3>今天</h3>
            <p>{plans.length > 0 ? `${todayRecordCount} / ${plans.length} 个计划有今天的记录` : '还没有计划'}</p>
          </div>
          <span className="plan-center-hint">{formatCn(today)}</span>
        </div>

        {plans.length === 0 ? (
          <div className="plan-center-empty">
            <div className="plan-center-empty-faces">
              <MoodFace mood="happy" size={42} />
              <MoodFace mood="calm" size={36} />
            </div>
            <div>
              <h4>不是逼自己，是给想做的事留个位置</h4>
              <p>看书、跑步、早睡早起、认真吃饭，都可以是一件事。</p>
            </div>
            <button type="button" className="btn-ghost" onClick={onNew}>
              加第一个计划
            </button>
          </div>
        ) : (
          <div className="plan-center-today-list">
            {plans.map((plan) => {
              const status = planStatusOn(plan, today)
              const record = plan.records?.[today]
              const due = planDueOnDate(plan, today)
              const streak = planStreak(plan, today)
              const weekCount = planWeekCount(plan, today)
              const windowStats = planWindowStats(plan, today, 28)
              return (
                <article className={`plan-today-row ${statusClass(status)}`} key={plan.id}>
                  <span className="plan-today-color" style={{ background: plan.color }} />
                  <div className="plan-today-main">
                    <div className="plan-today-head">
                      <button
                        type="button"
                        className="plan-today-title"
                        onClick={() => onOpenDetail(plan)}
                      >
                        {plan.title}
                        <Icon name="right" size={12} />
                      </button>
                      <span className={`plan-today-status ${statusClass(status)}`}>
                        {status === 'none' && !due ? '今天不用' : planLogStatusLabel(status)}
                      </span>
                    </div>
                    <p className="plan-today-sub">{planSubtitle(plan)}</p>
                    {record?.note && <p className="plan-today-note">“{record.note}”</p>}
                    <div className="plan-today-foot">
                      <span>
                        连续 {streak} 天 · 近 28 天 {windowStats.rate}% · 本周 {weekCount} 次
                      </span>
                      {record?.mood && <MoodFace mood={record.mood} size={18} />}
                      <button
                        type="button"
                        className="plan-today-record"
                        onClick={() => onRecord(plan, today)}
                      >
                        {status === 'none' ? '记录今天' : '改一改'}
                      </button>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      <section className="plan-center-block plan-center-history">
        <div className="plan-center-block-head">
          <div>
            <h3>计划记录</h3>
            <p>像日记一样，写给今天；写下来，才知道自己走到了哪里。</p>
          </div>
          <span className="plan-center-hint">{logs.length} 条</span>
        </div>

        <div className="plan-log-filters" role="group" aria-label="筛选计划记录">
          {LOG_FILTERS.map((item) => (
            <button
              type="button"
              key={item.id}
              className={`plan-log-filter ${logFilter === item.id ? 'active' : ''}`}
              onClick={() => setLogFilter(item.id)}
            >
              {item.label}
              {item.id !== 'all' && <em>{logs.filter((log) => log.log.status === item.id).length}</em>}
            </button>
          ))}
        </div>

        {filteredLogs.length === 0 ? (
          <div className="plan-center-history-empty">
            <p>{logs.length === 0 ? '还没有计划记录。今天做完一件，就回来写一句。' : '这一类还没有记录。'}</p>
          </div>
        ) : (
          <div className="plan-log-list">
            {filteredLogs.slice(0, 60).map((item) => (
              <PlanLogRow item={item} key={item.id} />
            ))}
          </div>
        )}
      </section>
    </FullScreenPanel>
  )
}
