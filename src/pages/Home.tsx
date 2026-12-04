import { dateKey, formatCn, greeting, weekdayCn } from '../lib/dates'
import type { Entry, MoodId, Todo } from '../types'
import { MoodFace } from '../components/MoodFace'
import { MoodOrbit } from '../components/MoodOrbit'
import { EntryCard } from '../components/EntryCard'
import { Icon } from '../components/Icon'
import { promptForDate } from '../components/Composer'
import { onThisDay } from '../lib/stats'
import { todoDueLabel, todoIsOverdue, todoSort } from '../lib/todos'

export function HomePage({
  today,
  entry,
  todayCount = 0,
  entries,
  todos,
  reminderDue,
  onDismissReminder,
  onStart,
  onOpen,
  onOpenTodos,
  onToggleTodo,
  onBackfillYesterday,
  celebrate = false,
  orbitMoods,
}: {
  today: string
  entry?: Entry
  todayCount?: number
  entries: Entry[]
  todos: Todo[]
  reminderDue: boolean
  onDismissReminder: () => void
  onStart: (mood?: MoodId) => void
  onOpen: (entry: Entry) => void
  onOpenTodos: () => void
  onToggleTodo: (id: string) => void
  onBackfillYesterday: () => void
  celebrate?: boolean
  orbitMoods?: MoodId[]
}) {
  const memories = onThisDay(entries, today)
  const yesterday = dateKey(new Date(Date.now() - 86400000))
  const yesterdayMissing = !entries.some((e) => e.date === yesterday)
  const prompt = promptForDate(today)
  const openTodos = todos.filter((todo) => !todo.done).sort(todoSort)
  const previewTodos = openTodos.slice(0, 2)
  const hiddenTodoCount = Math.max(0, openTodos.length - previewTodos.length)
  const doneTodos = todos.filter((todo) => todo.done).length

  return (
    <div className="page home-page">
      <header className="page-head">
        <div>
          <p className="greeting">
            {greeting()}
            {entry ? '，今天已经记下了' : '，今天也留一笔吧'}
          </p>
          <h1>
            {formatCn(today)} <span className="weekday">{weekdayCn(today)}</span>
          </h1>
        </div>
      </header>

      {reminderDue && !entry && (
        <div className="reminder-banner">
          <span>今天还没记一笔，想写的时候再留一句就好。</span>
          <button type="button" onClick={onDismissReminder} aria-label="知道了">
            <Icon name="close" size={16} />
          </button>
        </div>
      )}

      {entry ? (
        <section className="today-section">
          <div className="today-label">
            <span className="dot" /> 今天{todayCount > 1 ? ` · ${todayCount} 条` : ''}
          </div>
          <EntryCard
            entry={entry}
            onClick={() => onOpen(entry)}
            celebrate={celebrate}
            showTime={todayCount > 1}
          />
          <button type="button" className="btn-ghost" onClick={() => onStart()}>
            <Icon name="edit" size={18} />
            再补一句 / 修改今天
          </button>
          {yesterdayMissing && (
            <button type="button" className="backfill-link" onClick={onBackfillYesterday}>
              昨天漏了？补记一下
            </button>
          )}
        </section>
      ) : (
        <section className="hero-card">
          <div className="hero-tag">
            <Icon name="sparkle" size={15} /> 今日一问
          </div>
          <h2 className="hero-question">{prompt}</h2>
          <p className="hero-sub">点下面的 +，或选一个心情，30 秒记一笔。</p>
          {yesterdayMissing && (
            <button type="button" className="backfill-link" onClick={onBackfillYesterday}>
              昨天漏了？补记一下
            </button>
          )}
        </section>
      )}

      <section className="todo-home-card" aria-label="待办">
        <div className="todo-home-head">
          <div className="todo-home-title">
            <span className="todo-home-icon">
              <Icon name="check" size={14} />
            </span>
            <b>待办</b>
            {openTodos.length > 0 && <em>{openTodos.length} 件</em>}
          </div>
          <button type="button" className="todo-home-open" onClick={onOpenTodos}>
            查看全部 <Icon name="right" size={14} />
          </button>
        </div>

        {previewTodos.length > 0 ? (
          <div className="todo-home-list">
            {previewTodos.map((todo) => {
              const overdue = todoIsOverdue(todo, today)
              return (
                <div className="todo-home-row" key={todo.id}>
                  <button
                    type="button"
                    className="todo-home-check"
                    onClick={() => onToggleTodo(todo.id)}
                    aria-label={`完成${todo.title}`}
                  >
                    <span />
                  </button>
                  <button type="button" className="todo-home-main" onClick={onOpenTodos}>
                    <span className="todo-home-row-title">{todo.title}</span>
                    <span className={`todo-home-row-due ${overdue ? 'overdue' : ''}`}>
                      {todoDueLabel(todo, today)}
                    </span>
                  </button>
                </div>
              )
            })}
            {hiddenTodoCount > 0 && (
              <button type="button" className="todo-home-more" onClick={onOpenTodos}>
                还有 {hiddenTodoCount} 件，点开看全部
              </button>
            )}
          </div>
        ) : (
          <button type="button" className="todo-home-empty" onClick={onOpenTodos}>
            <span>把要办的事放这里，比如办护照、取快递。</span>
            <span className="todo-home-empty-add">
              <Icon name="plus" size={13} /> 加一件
            </span>
          </button>
        )}

        {doneTodos > 0 && <p className="todo-home-done">已经办完 {doneTodos} 件</p>}
      </section>

      {memories.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h2>往年今日</h2>
            <span className="section-hint">时间埋下的回信</span>
          </div>
          {memories.map((item) => (
            <EntryCard key={item.id} entry={item} onClick={() => onOpen(item)} compact />
          ))}
        </section>
      )}

      <footer className="home-quote">
        <MoodFace mood="calm" size={26} />
        <p>日子不是被记住才存在，但被记下的日子，回头看会发光。</p>
      </footer>

      <MoodOrbit onStart={onStart} moodIds={orbitMoods} />
    </div>
  )
}
