import { useEffect, useMemo, useState } from 'react'
import type { Todo } from '../types'
import { dateKey } from '../lib/dates'
import { newId } from '../lib/db'
import {
  groupTodos,
  normalizeTodo,
  todoDateWithOffset,
  todoDateTime,
  todoDueLabel,
  todoIsOverdue,
  todoReminderLabel,
} from '../lib/todos'
import { pushBackHandler } from '../lib/backButton'
import { FullScreenPanel } from './FullScreenPanel'
import { Modal } from './Modal'
import { Icon } from './Icon'

function freshTodo(today: string): Todo {
  return {
    id: newId(),
    title: '',
    note: '',
    dueDate: today,
    dueTime: '',
    reminder: false,
    done: false,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }
}

function signature(todo: Todo | null): string {
  if (!todo) return ''
  return [todo.title, todo.note || '', todo.dueDate || '', todo.dueTime || '', todo.reminder, todo.done].join('|')
}

export function TodoPanel({
  open,
  todos,
  today,
  focusId,
  onFocusConsumed,
  onClose,
  onSave,
  onDelete,
  onToggle,
}: {
  open: boolean
  todos: Todo[]
  today: string
  focusId?: string | null
  onFocusConsumed?: () => void
  onClose: () => void
  onSave: (todo: Todo) => void | Promise<void>
  onDelete: (id: string) => void | Promise<void>
  onToggle: (id: string) => void | Promise<void>
}) {
  const [editorOpen, setEditorOpen] = useState(false)
  const [editor, setEditor] = useState<Todo | null>(null)
  const [baseline, setBaseline] = useState('')
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [leaveConfirm, setLeaveConfirm] = useState(false)
  const [showDone, setShowDone] = useState(false)

  const groups = useMemo(() => groupTodos(todos, today), [todos, today])
  const overdueCount = groups.today.filter((todo) => todoIsOverdue(todo, today)).length
  const doneCount = todos.filter((todo) => todo.done).length
  const openCount = groups.today.length + groups.upcoming.length + groups.anytime.length
  const dirty = editorOpen && Boolean(editor) && signature(editor) !== baseline

  function openNew() {
    const next = freshTodo(today)
    setEditor(next)
    setBaseline(signature(next))
    setError('')
    setConfirmDelete(false)
    setLeaveConfirm(false)
    setEditorOpen(true)
  }

  function openEdit(todo: Todo) {
    const next = normalizeTodo(todo)
    setEditor(next)
    setBaseline(signature(next))
    setError('')
    setConfirmDelete(false)
    setLeaveConfirm(false)
    setEditorOpen(true)
  }

  function closeEditor() {
    setEditorOpen(false)
    setEditor(null)
    setError('')
    setConfirmDelete(false)
  }

  function requestCloseEditor() {
    if (dirty) {
      setLeaveConfirm(true)
      return
    }
    closeEditor()
  }

  function requestClosePanel() {
    if (editorOpen) {
      requestCloseEditor()
      return
    }
    onClose()
  }

  useEffect(() => {
    if (!open) return
    return pushBackHandler(() => {
      if (leaveConfirm) {
        setLeaveConfirm(false)
        return true
      }
      if (confirmDelete) {
        setConfirmDelete(false)
        return true
      }
      if (editorOpen) {
        if (dirty) setLeaveConfirm(true)
        else closeEditor()
        return true
      }
      onClose()
      return true
    })
  }, [open, editorOpen, leaveConfirm, confirmDelete, dirty, onClose])

  useEffect(() => {
    if (!open || !focusId) return
    const target = todos.find((item) => item.id === focusId)
    if (target) openEdit(target)
    onFocusConsumed?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, focusId, todos])

  function patchEditor(patch: Partial<Todo>) {
    setEditor((current) => (current ? { ...current, ...patch } : current))
    setError('')
  }

  function pickDate(nextDate: string) {
    patchEditor({
      dueDate: nextDate || undefined,
      dueTime: nextDate ? editor?.dueTime || '' : '',
      reminder: Boolean(nextDate && editor?.reminder),
    })
  }

  async function saveEditor() {
    if (!editor) return
    const title = editor.title.trim()
    if (!title) {
      setError('先写一下要办什么。')
      return
    }
    if (editor.dueTime && !editor.dueDate) {
      setError('先选一个日期，再填时间。')
      return
    }
    const next: Todo = {
      ...editor,
      title,
      note: editor.note?.trim() || undefined,
      dueDate: editor.dueDate || undefined,
      dueTime: editor.dueTime || undefined,
      reminder: Boolean(editor.dueDate && editor.reminder),
      updatedAt: Date.now(),
      completedAt: editor.done ? editor.completedAt || Date.now() : undefined,
    }
    await onSave(next)
    closeEditor()
  }

  async function removeEditor() {
    if (!editor) return
    await onDelete(editor.id)
    closeEditor()
  }

  return (
    <FullScreenPanel
      open={open}
      onClose={requestClosePanel}
      kicker="把要办的事放进来"
      title="待办"
      className="todo-screen"
      action={
        <button type="button" className="fs-check" onClick={openNew} aria-label="新建待办">
          <Icon name="plus" size={22} />
        </button>
      }
    >
      {openCount === 0 && doneCount === 0 ? (
        <section className="todo-empty">
          <span className="todo-empty-icon">
            <Icon name="check" size={32} />
          </span>
          <h3>还没有待办</h3>
          <p>把要办的事写下来，给它一个日子；到点会提醒你。</p>
          <button type="button" className="btn-ghost todo-empty-btn" onClick={openNew}>
            加一件要办的事
          </button>
        </section>
      ) : (
        <>
          <div className="todo-summary">
            <span>
              <b>{groups.today.length}</b>
              <em>今天</em>
            </span>
            <span>
              <b>{groups.upcoming.length}</b>
              <em>接下来</em>
            </span>
            <span>
              <b>{groups.anytime.length}</b>
              <em>随时</em>
            </span>
            <span>
              <b>{doneCount}</b>
              <em>已完成</em>
            </span>
          </div>

          {groups.today.length > 0 && (
            <section className="todo-group">
              <div className="todo-group-head">
                <h3>今天</h3>
                <span>{overdueCount > 0 ? `含 ${overdueCount} 件逾期` : `${groups.today.length} 件`}</span>
              </div>
              {groups.today.map((todo) => (
                <TodoRow key={todo.id} todo={todo} today={today} onOpen={openEdit} onToggle={onToggle} />
              ))}
            </section>
          )}

          {groups.upcoming.length > 0 && (
            <section className="todo-group">
              <div className="todo-group-head">
                <h3>接下来</h3>
                <span>{groups.upcoming.length} 件</span>
              </div>
              {groups.upcoming.map((todo) => (
                <TodoRow key={todo.id} todo={todo} today={today} onOpen={openEdit} onToggle={onToggle} />
              ))}
            </section>
          )}

          {groups.anytime.length > 0 && (
            <section className="todo-group">
              <div className="todo-group-head">
                <h3>随时</h3>
                <span>想到就办</span>
              </div>
              {groups.anytime.map((todo) => (
                <TodoRow key={todo.id} todo={todo} today={today} onOpen={openEdit} onToggle={onToggle} />
              ))}
            </section>
          )}

          {doneCount > 0 && (
            <section className="todo-group todo-done-group">
              <button type="button" className="todo-done-toggle" onClick={() => setShowDone((value) => !value)}>
                <h3>已完成</h3>
                <span>{doneCount} 件 · {showDone ? '收起来' : '展开'}</span>
                <Icon name={showDone ? 'left' : 'right'} size={16} />
              </button>
              {showDone &&
                groups.done.map((todo) => (
                  <TodoRow key={todo.id} todo={todo} today={today} onOpen={openEdit} onToggle={onToggle} />
                ))}
            </section>
          )}

          {openCount === 0 && (
            <p className="todo-clear-note">
              <Icon name="check" size={15} /> 今天要办的事都清空了，慢慢来。
            </p>
          )}
        </>
      )}

      <p className="fs-note">
        待办只放在这台手机里。设了日子和提醒后，装成 App 会在到点时发一条本地通知；网页版不能后台推送。没填时间按当天 09:00 提醒，今天 09:00 已过就不再补发。
      </p>

      <Modal open={editorOpen} onClose={requestCloseEditor} wide>
        {editor && (
          <div className="todo-form">
            <div className="plan-form-head">
              <div>
                <p className="sheet-eyebrow">Metano · 待办</p>
                <h2>{todos.some((item) => item.id === editor.id) ? '改一下这件事' : '加一件事'}</h2>
              </div>
              <button type="button" className="icon-btn" onClick={requestCloseEditor} aria-label="关闭">
                <Icon name="close" size={18} />
              </button>
            </div>

            <label className="plan-field">
              <span>要办什么</span>
              <input
                className="plan-input"
                value={editor.title}
                onChange={(event) => patchEditor({ title: event.target.value.slice(0, 60) })}
                placeholder="比如：去办护照、取快递"
                maxLength={60}
                autoFocus
              />
            </label>

            <label className="plan-field">
              <span>补充一句（可不填）</span>
              <input
                className="plan-input"
                value={editor.note || ''}
                onChange={(event) => patchEditor({ note: event.target.value.slice(0, 200) })}
                placeholder="比如：带上身份证、周六上午去"
                maxLength={200}
              />
            </label>

            <div className="todo-date-block">
              <span className="plan-field-label">什么时候</span>
              <div className="todo-date-chips">
                {[
                  { label: '今天', value: today },
                  { label: '明天', value: todoDateWithOffset(today, 1) },
                  { label: '后天', value: todoDateWithOffset(today, 2) },
                ].map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    className={editor.dueDate === item.value ? 'on' : ''}
                    onClick={() => pickDate(item.value)}
                  >
                    {item.label}
                  </button>
                ))}
                <button
                  type="button"
                  className={!editor.dueDate ? 'on' : ''}
                  onClick={() => pickDate('')}
                >
                  不设日子
                </button>
              </div>
              <div className="plan-field-row">
                <label className="plan-field">
                  <span>日期</span>
                  <input
                    className="plan-input"
                    type="date"
                    value={editor.dueDate || ''}
                    onChange={(event) => pickDate(event.target.value)}
                  />
                </label>
                <label className="plan-field">
                  <span>时间（可不填）</span>
                  <input
                    className="plan-input"
                    type="time"
                    value={editor.dueTime || ''}
                    onChange={(event) => patchEditor({ dueTime: event.target.value })}
                    disabled={!editor.dueDate}
                  />
                </label>
              </div>
              <p className="plan-form-hint">
                {editor.dueDate
                  ? `到 ${editor.dueDate}${editor.dueTime ? ` ${editor.dueTime}` : ' 09:00'} 提醒你；没填时间按当天 09:00。`
                  : '不设日子也可以先记下来，放进「随时」里。'}
              </p>
            </div>

            <div className="plan-reminder-row">
              <div>
                <span className="plan-field-label">提醒我</span>
                <p>有日期才能提醒；到点发一条本地通知。</p>
              </div>
              <button
                type="button"
                className={`plan-toggle ${editor.reminder ? 'on' : ''}`}
                onClick={() => patchEditor({ reminder: !editor.reminder })}
                disabled={!editor.dueDate}
                aria-label="切换待办提醒"
              >
                <span />
              </button>
            </div>
            {editor.reminder && editor.dueDate && (
              <p className="todo-reminder-preview">
                <Icon name="bell" size={14} /> {todoReminderLabel(editor)}
                {!editor.dueTime && dateKey() === editor.dueDate && todoDateTime(editor) && todoDateTime(editor)!.getTime() < Date.now()
                  ? ' · 今天这个时间已经过了，不会补发'
                  : ''}
              </p>
            )}

            {error && <p className="form-error">{error}</p>}

            <button type="button" className="btn-primary plan-save" onClick={() => void saveEditor()}>
              保存待办
            </button>

            {todos.some((item) => item.id === editor.id) && (
              <div className="plan-delete-wrap">
                {!confirmDelete ? (
                  <button type="button" className="plan-delete" onClick={() => setConfirmDelete(true)}>
                    删除这件待办
                  </button>
                ) : (
                  <div className="plan-delete-confirm">
                    <span>删掉后这件事就从待办里消失了，确定吗？</span>
                    <button type="button" className="plan-delete" onClick={() => void removeEditor()}>
                      确定删除
                    </button>
                    <button type="button" className="plan-cancel-delete" onClick={() => setConfirmDelete(false)}>
                      再想想
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      {leaveConfirm && (
        <Modal open onClose={() => setLeaveConfirm(false)}>
          <div className="back-confirm">
            <button
              type="button"
              className="icon-btn back-confirm-close"
              onClick={() => setLeaveConfirm(false)}
              aria-label="关闭保存提示"
            >
              <Icon name="close" size={18} />
            </button>
            <p className="sheet-eyebrow">Metano · 待办</p>
            <h2>这件事还没保存</h2>
            <p>要保存后离开，还是不保存直接走？</p>
            <div className="back-confirm-actions">
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  setLeaveConfirm(false)
                  void saveEditor()
                }}
              >
                保存并离开
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setLeaveConfirm(false)
                  closeEditor()
                }}
              >
                不保存，离开
              </button>
              <button type="button" className="btn-ghost" onClick={() => setLeaveConfirm(false)}>
                继续编辑
              </button>
            </div>
          </div>
        </Modal>
      )}
    </FullScreenPanel>
  )
}

export function TodoRow({
  todo,
  today,
  onOpen,
  onToggle,
}: {
  todo: Todo
  today: string
  onOpen: (todo: Todo) => void
  onToggle: (id: string) => void
}) {
  const overdue = todoIsOverdue(todo, today)
  return (
    <article className={`todo-item ${todo.done ? 'done' : ''}`}>
      <button
        type="button"
        className={`todo-check ${todo.done ? 'on' : ''}`}
        onClick={() => onToggle(todo.id)}
        aria-label={todo.done ? `撤销完成${todo.title}` : `完成${todo.title}`}
      >
        {todo.done && <Icon name="check" size={15} />}
      </button>
      <button type="button" className="todo-main" onClick={() => onOpen(todo)}>
        <span className="todo-title">{todo.title}</span>
        <span className="todo-meta">
          <span className={`todo-date ${overdue ? 'overdue' : ''}`}>{todoDueLabel(todo, today)}</span>
          {todo.reminder && todo.dueDate && (
            <span className="todo-reminder">
              <Icon name="bell" size={12} />
              {todoReminderLabel(todo)}
            </span>
          )}
        </span>
        {todo.note && <span className="todo-note-text">{todo.note}</span>}
      </button>
      <button type="button" className="todo-edit" onClick={() => onOpen(todo)} aria-label={`编辑${todo.title}`}>
        <Icon name="edit" size={15} />
      </button>
    </article>
  )
}
