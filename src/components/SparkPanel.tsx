import { useMemo, useState } from 'react'
import type { Entry } from '../types'
import { formatCn, monthGrid, parseKey, shiftMonth, WEEK_CN } from '../lib/dates'
import { sparkDays } from '../lib/stats'
import { FullScreenPanel } from './FullScreenPanel'
import { Icon } from './Icon'

function monthLabel(key: string): string {
  return `${Number(key.slice(0, 4))}年${Number(key.slice(5, 7))}月`
}

export function SparkPanel({
  entries,
  today,
  open,
  onClose,
}: {
  entries: Entry[]
  today: string
  open: boolean
  onClose: () => void
}) {
  const days = useMemo(() => sparkDays(entries), [entries])
  const [view, setView] = useState(() => {
    const d = parseKey(today)
    return { year: d.getFullYear(), monthIndex: d.getMonth() }
  })

  const sparkSet = useMemo(() => new Set(days), [days])
  const prefix = `${view.year}-${String(view.monthIndex + 1).padStart(2, '0')}`
  const monthDays = days.filter((day) => day.startsWith(prefix))
  const total = days.length
  const first = days[0]
  const latest = days[days.length - 1]
  const todayHasSpark = sparkSet.has(today)
  const cells = monthGrid(view.year, view.monthIndex)
  const current = parseKey(today)
  const isCurrentMonth =
    view.year === current.getFullYear() && view.monthIndex === current.getMonth()

  const groups = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const day of [...days].reverse()) {
      const month = day.slice(0, 7)
      const list = map.get(month) || []
      list.push(day)
      map.set(month, list)
    }
    return [...map.entries()].map(([month, items]) => ({
      month,
      label: monthLabel(month),
      items,
    }))
  }, [days])

  function moveMonth(delta: number) {
    const next = shiftMonth(view.year, view.monthIndex, delta)
    setView({ year: next.year, monthIndex: next.monthIndex })
  }

  const heroCopy =
    total === 0
      ? '还没有第一个火花，写下今天就会亮起来。'
      : todayHasSpark
        ? '今天的火花已经记下了，稳稳在。'
        : `今天还没写也没关系，火花不会没掉；下一次写下，就是第 ${total + 1} 个。`

  return (
    <FullScreenPanel
      open={open}
      onClose={onClose}
      kicker="每写一天，就多一个火花"
      title="火花记录"
      className="spark-screen"
    >
      <section className="spark-hero">
        <span className="spark-hero-flame">
          <Icon name="flame" size={30} />
        </span>
        <div className="spark-hero-main">
          <p className="spark-hero-count">
            <b>{total}</b>
            <em>个火花</em>
          </p>
          <p className="spark-hero-note">{heroCopy}</p>
        </div>
      </section>

      <div className="spark-summary">
        <span>
          <b>{monthDays.length}</b>
          <em>本月</em>
        </span>
        <span>
          <b>{first ? formatCn(first) : '—'}</b>
          <em>第一个</em>
        </span>
        <span>
          <b>{latest ? formatCn(latest) : '—'}</b>
          <em>最近</em>
        </span>
      </div>

      <section className="spark-month-card">
        <div className="spark-month-head">
          <button type="button" className="icon-btn" onClick={() => moveMonth(-1)} aria-label="上个月">
            <Icon name="left" size={20} />
          </button>
          <div className="spark-month-title">
            <b>
              {view.year}年{view.monthIndex + 1}月
            </b>
            <span>{monthDays.length} 个火花</span>
          </div>
          <button type="button" className="icon-btn" onClick={() => moveMonth(1)} aria-label="下个月">
            <Icon name="right" size={20} />
          </button>
        </div>

        <div className="spark-weekdays">
          {WEEK_CN.map((weekday) => (
            <span key={weekday}>{weekday}</span>
          ))}
        </div>

        <div className="spark-grid">
          {cells.map((cell, index) => {
            if (!cell.key || !cell.day) return <span key={index} className="spark-day empty" />
            const hasSpark = sparkSet.has(cell.key)
            const isToday = cell.key === today
            const future = cell.key > today
            return (
              <span
                key={cell.key}
                className={`spark-day ${hasSpark ? 'has' : ''} ${isToday ? 'today' : ''} ${
                  future ? 'future' : ''
                }`}
              >
                <span className="spark-day-num">{cell.day}</span>
                {hasSpark ? (
                  <Icon name="flame" size={15} />
                ) : (
                  <span className="spark-day-dot" aria-hidden="true" />
                )}
              </span>
            )
          })}
        </div>

        {!isCurrentMonth && (
          <button
            type="button"
            className="spark-back-today"
            onClick={() =>
              setView({ year: current.getFullYear(), monthIndex: current.getMonth() })
            }
          >
            回到本月
          </button>
        )}
      </section>

      <section className="spark-dates-card">
        <div className="spark-dates-head">
          <h3>火花日期</h3>
          <span>共 {total} 天</span>
        </div>
        {groups.length > 0 ? (
          groups.map((group) => (
            <div className="spark-date-group" key={group.month}>
              <span className="spark-date-month">{group.label}</span>
              <div className="spark-date-chips">
                {group.items.map((day) => (
                  <span className="spark-date-chip" key={day}>
                    {formatCn(day)}
                  </span>
                ))}
              </div>
            </div>
          ))
        ) : (
          <p className="spark-dates-empty">还没有火花日期，写下第一篇就会出现在这里。</p>
        )}
      </section>

      <p className="fs-note">
        火花只记“有写下的一天”。同一天写多篇也只算一个；中间漏写不会清零，下一次写下就接着累积。
      </p>
    </FullScreenPanel>
  )
}
