import { useEffect, useState } from 'react'
import type {
  CalendarEvent,
  Entry,
  EntryKind,
  LearnedCategory,
  MoodId,
  Plan,
  PlanCheckIn,
  ReminderSetting,
  ReportSnapshot,
  TabId,
  Todo,
} from './types'
import { dateKey, pad2 } from './lib/dates'
import { db, getSetting, loadEntries, setSetting } from './lib/db'
import { classify, learnFromCorrection } from './lib/classify'
import {
  isNative,
  saveBackupNative,
  scheduleEventReminders,
  schedulePlanReminders,
  scheduleReminder,
  scheduleTodoReminders,
} from './lib/native'
import { BRAND_STORY } from './lib/brand'
import { configureSound, playUiSound } from './lib/sound'
import { applyPreferencesToDocument, usePreferences } from './lib/prefs'
import { birthdayToEvent } from './lib/events'
import { ensureReports } from './lib/reports'
import { normalizeTodo } from './lib/todos'
import {
  DEFAULT_KEYWORDS,
  KEYWORDS_SEED_ADDITIONS,
  KEYWORDS_SEED_VERSION,
  MAX_KEYWORDS,
  normalizeKeyword,
  normalizeKeywords,
} from './lib/keywords'
import { pushBackHandler, startBackButton } from './lib/backButton'
import { HomePage } from './pages/Home'
import { CalendarPage } from './pages/CalendarPage'
import { ReviewPage } from './pages/ReviewPage'
import { SearchPage } from './pages/SearchPage'
import { SettingsPage } from './pages/SettingsPage'
import { Composer } from './components/Composer'
import { EntryDetail } from './components/EntryDetail'
import { LockScreen } from './components/LockScreen'
import { WelcomeCover } from './components/WelcomeCover'
import { DailyQuoteCard } from './components/DailyQuote'
import { TodoPanel } from './components/TodoPanel'
import { KeywordPanel } from './components/KeywordPanel'
import { dailyQuoteFor } from './lib/dailyQuotes'
import { Modal } from './components/Modal'
import { Icon } from './components/Icon'

type ModalState = {
  mode: 'view' | 'edit' | 'new'
  date: string
  entry?: Entry
  entryKind?: EntryKind
  presetMood?: MoodId
  motion?: 'prev' | 'next' | 'none'
}

const TABS: { id: TabId; label: string; icon: string }[] = [
  { id: 'today', label: '今天', icon: 'sun' },
  { id: 'calendar', label: '日历', icon: 'calendar' },
  { id: 'review', label: '回顾', icon: 'sparkle' },
  { id: 'search', label: '搜索', icon: 'search' },
  { id: 'settings', label: '我的', icon: 'sliders' },
]

export function App() {
  const today = dateKey()
  const yesterday = dateKey(new Date(Date.now() - 86400000))

  const [entries, setEntries] = useState<Entry[]>([])
  const [tab, setTab] = useState<TabId>('today')
  const [tabMotion, setTabMotion] = useState<'forward' | 'back'>('forward')
  const [modal, setModal] = useState<ModalState | null>(null)
  const [toast, setToast] = useState('')
  const [justSaved, setJustSaved] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [locked, setLocked] = useState(false)
  const [pin, setPin] = useState<string | undefined>(undefined)
  const [coverVisible, setCoverVisible] = useState(
    () => new URLSearchParams(window.location.search).get('cover') !== '0',
  )
  const [reminder, setReminder] = useState<ReminderSetting>({ enabled: false, time: '22:30' })
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [learned, setLearned] = useState<Record<string, LearnedCategory>>({})
  const [plans, setPlans] = useState<Plan[]>([])
  const [planTags, setPlanTags] = useState<string[]>([])
  const [planCenterSignal, setPlanCenterSignal] = useState(0)
  const [todos, setTodos] = useState<Todo[]>([])
  const [todoOpen, setTodoOpen] = useState(false)
  const [todoFocus, setTodoFocus] = useState<string | null>(null)
  const [keywords, setKeywords] = useState<string[]>([...DEFAULT_KEYWORDS])
  const [keywordOpen, setKeywordOpen] = useState(false)
  const [keywordFocus, setKeywordFocus] = useState('')
  const [events, setEvents] = useState<CalendarEvent[]>([])
  const [reports, setReports] = useState<Record<string, ReportSnapshot>>({})
  const [reminderDue, setReminderDue] = useState(false)
  const [quoteOpen, setQuoteOpen] = useState(false)
  const prefs = usePreferences()

  useEffect(() => {
    if (isNative) document.documentElement.classList.add('native-app')
  }, [])

  useEffect(() => {
    applyPreferencesToDocument(prefs)
    if (prefs.theme !== 'system' || typeof window.matchMedia !== 'function') return
    const query = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => applyPreferencesToDocument(prefs)
    query.addEventListener?.('change', onChange)
    return () => query.removeEventListener?.('change', onChange)
  }, [prefs])

  useEffect(() => {
    let alive = true
    ;(async () => {
      const list = await loadEntries()
      const storedPin = await getSetting<string | undefined>('pin', undefined)
      const storedReminder = await getSetting<ReminderSetting>('reminder', {
        enabled: false,
        time: '22:30',
      })
      const storedSound = await getSetting<boolean>('sound', true)
      const storedLearned = await getSetting<Record<string, LearnedCategory>>('learned', {})
      const storedPlans = await getSetting<Plan[]>('plans', [])
      const storedPlanTags = await getSetting<string[]>('planTags', [])
      const storedTodos = await getSetting<Todo[]>('todos', [])
      const storedKeywords = await getSetting<string[] | undefined>('keywords', undefined)
      const storedKeywordSeed = await getSetting<number>('keywordsSeed', 0)
      const storedEvents = await getSetting<CalendarEvent[]>('events', [])
      const storedReports = await getSetting<Record<string, ReportSnapshot>>('reports', {})
      const storedBirthday = await getSetting<{
        calendar: 'solar' | 'lunar'
        month: number
        day: number
        time: string
      } | undefined>('birthday', undefined)
      let initialKeywords = normalizeKeywords(storedKeywords)
      if (storedKeywordSeed < KEYWORDS_SEED_VERSION) {
        if (Array.isArray(storedKeywords)) {
          const missing = KEYWORDS_SEED_ADDITIONS.filter((word) => !initialKeywords.includes(word))
          if (missing.length > 0 && initialKeywords.length + missing.length <= MAX_KEYWORDS) {
            initialKeywords = [...initialKeywords, ...missing]
            await setSetting('keywords', initialKeywords)
          }
        }
        await setSetting('keywordsSeed', KEYWORDS_SEED_VERSION)
      }
      if (!alive) return
      setEntries(list)
      setPin(storedPin || undefined)
      setReminder(storedReminder || { enabled: false, time: '22:30' })
      setSoundEnabled(storedSound !== false)
      setLearned(storedLearned || {})
      setPlans(Array.isArray(storedPlans) ? storedPlans : [])
      setPlanTags(Array.isArray(storedPlanTags) ? storedPlanTags : [])
      setTodos(Array.isArray(storedTodos) ? storedTodos : [])
      setKeywords(initialKeywords)
      setReports(storedReports && typeof storedReports === 'object' ? storedReports : {})
      setEvents(
        Array.isArray(storedEvents) && storedEvents.length > 0
          ? storedEvents
          : storedBirthday
            ? [birthdayToEvent(storedBirthday)]
            : [],
      )
      if (storedBirthday && (!Array.isArray(storedEvents) || storedEvents.length === 0)) {
        const migrated = [birthdayToEvent(storedBirthday)]
        await setSetting('events', migrated)
        await db.settings.delete('birthday')
        if (alive) setEvents(migrated)
      }
      // 真正退出（页面卸载 / Activity 结束）时留下的标记；普通切后台不会写入。
      if (localStorage.getItem('metano-relock') === '1') {
        localStorage.removeItem('metano-relock')
        sessionStorage.removeItem('dd-unlocked')
      }
      const unlocked = sessionStorage.getItem('dd-unlocked') === '1'
      setLocked(Boolean(storedPin) && !unlocked)
      setLoaded(true)
      if (storedReminder?.enabled) {
        void scheduleReminder(true, storedReminder.time, list.some((e) => e.date === today))
      }
    })()
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    if (!loaded) return
    const next = ensureReports(entries, events, today, reports)
    if (next === reports) return
    setReports(next)
    void setSetting('reports', next)
  }, [loaded, entries, events, today, reports])

  useEffect(() => {
    if (!loaded) return
    return startBackButton()
  }, [loaded])

  useEffect(() => {
    if (modal?.mode !== 'view') return
    return pushBackHandler(() => {
      setModal(null)
      return true
    })
  }, [modal])

  useEffect(() => {
    if (!loaded) return
    void schedulePlanReminders(plans)
  }, [loaded, plans])

  useEffect(() => {
    if (!loaded) return
    void scheduleTodoReminders(todos)
  }, [loaded, todos])

  useEffect(() => {
    if (!loaded) return
    void scheduleEventReminders(events)
  }, [loaded, events])

  useEffect(() => {
    if (!loaded || !coverVisible) return
    const timer = window.setTimeout(() => setCoverVisible(false), 2200)
    return () => window.clearTimeout(timer)
  }, [loaded, coverVisible])

  // 每天第一次进入（封面之后、密码解锁之后）只弹一次今天的插画和那句话。
  useEffect(() => {
    if (!loaded || coverVisible || (locked && pin)) return
    if (localStorage.getItem('metano-daily-quote') === today) return
    setQuoteOpen(true)
  }, [loaded, coverVisible, locked, pin, today])

  // 页面真正卸载/被 Activity 结束时写重锁标记；普通切后台不会触发。
  useEffect(() => {
    if (!loaded || !pin) return
    function markForRelock() {
      try {
        localStorage.setItem('metano-relock', '1')
      } catch {
        /* 本地存储不可用时，下一次启动会因为没有 session 解锁而自动锁上 */
      }
    }
    window.addEventListener('pagehide', markForRelock)
    window.addEventListener('beforeunload', markForRelock)
    return () => {
      window.removeEventListener('pagehide', markForRelock)
      window.removeEventListener('beforeunload', markForRelock)
    }
  }, [loaded, pin])

  useEffect(() => {
    if (!loaded) return
    function check() {
      if (!reminder.enabled) {
        setReminderDue(false)
        return
      }
      const now = new Date()
      const hm = `${pad2(now.getHours())}:${pad2(now.getMinutes())}`
      const hasToday = entries.some((e) => e.date === today)
      const dismissed = localStorage.getItem('dd-reminder-dismissed')
      const due = hm >= reminder.time && !hasToday && dismissed !== today
      setReminderDue(due)

      if (!isNative && due && 'Notification' in window && Notification.permission === 'granted') {
        const notified = localStorage.getItem('dd-notified')
        if (notified !== today) {
          try {
            new Notification('Metano', { body: '今天还没记一笔，30 秒给它留个影子。' })
            localStorage.setItem('dd-notified', today)
          } catch {
            /* 某些浏览器不支持直接构造通知，站内提醒仍然有效 */
          }
        }
      }
    }
    check()
    const timer = window.setInterval(check, 60000)
    return () => window.clearInterval(timer)
  }, [loaded, reminder, entries, today])

  useEffect(() => {
    configureSound(soundEnabled)
  }, [soundEnabled])

  function showToast(message: string) {
    setToast(message)
    window.setTimeout(() => setToast(''), 2400)
  }

  async function refresh() {
    const list = await loadEntries()
    setEntries(list)
    return list
  }

  const todayEntries = entries.filter((e) => e.date === today)
  const todayEntry = todayEntries[0]
  const detailIndex = modal?.entry
    ? entries.findIndex((e) => e.id === modal.entry!.id)
    : -1

  function switchTab(next: TabId) {
    if (next === tab) return
    playUiSound('tab')
    const current = TABS.findIndex((item) => item.id === tab)
    const target = TABS.findIndex((item) => item.id === next)
    setTabMotion(target >= current ? 'forward' : 'back')
    setTab(next)
  }

  function openPlanCenter() {
    if (tab !== 'calendar') switchTab('calendar')
    setPlanCenterSignal((value) => value + 1)
  }

  function flipDetail(direction: 'prev' | 'next') {
    if (!modal?.entry) return
    const index = entries.findIndex((e) => e.id === modal.entry!.id)
    if (index < 0) return
    const step = direction === 'prev' ? 1 : -1
    const target = entries[index + step]
    if (!target) return
    setModal({ mode: 'view', date: target.date, entry: target, motion: direction })
  }

  function openDay(date: string) {
    playUiSound('open')
    setModal({ mode: 'new', date })
  }

  function startToday(mood?: MoodId) {
    playUiSound('open')
    const list = entries.filter((e) => e.date === today)
    if (!list.length || mood) {
      setModal({ mode: 'new', date: today, presetMood: mood })
    } else {
      setModal({ mode: 'edit', date: today, entry: list[0] })
    }
  }

  function startReview() {
    playUiSound('open')
    setModal({ mode: 'new', date: today, entryKind: 'review' })
  }

  function backfillYesterday() {
    playUiSound('open')
    const existing = entries.find((e) => e.date === yesterday)
    if (existing) setModal({ mode: 'view', date: yesterday, entry: existing })
    else setModal({ mode: 'new', date: yesterday })
  }

  async function handleSave(entry: Entry) {
    const editing = Boolean(modal?.entry)
    const dayCount = entries.filter((item) => item.date === entry.date).length
    await db.entries.put(entry)
    const list = await refresh()
    setModal(null)
    playUiSound('save')
    showToast(
      editing
        ? entry.kind === 'review'
          ? '复盘改好了。'
          : '改好了。'
        : entry.kind === 'review'
          ? '复盘收好了。'
          : dayCount > 0
            ? '又记下一条。今天的不同心情都留住了。'
            : '记下了。今天也被好好收好了。',
    )
    if (entry.date === today) {
      setJustSaved(entry.date)
      window.setTimeout(() => setJustSaved(''), 1500)
    }
    void scheduleReminder(
      reminder.enabled,
      reminder.time,
      list.some((item) => item.date === today),
    )
  }

  async function handleDelete(entry: Entry) {
    await db.entries.delete(entry.id)
    const list = await refresh()
    setModal(null)
    playUiSound('delete')
    showToast('这一条删掉了。')
    void scheduleReminder(
      reminder.enabled,
      reminder.time,
      list.some((item) => item.date === today),
    )
  }

  async function handleCategoryChange(entry: Entry, l1: string, l2?: string) {
    const text = `${entry.text} ${entry.progress || ''}`
    const nextLearned = learnFromCorrection(text, l1, l2, learned)
    await setSetting('learned', nextLearned)
    setLearned(nextLearned)
    const updated: Entry = { ...entry, category: { l1, l2, auto: false }, updatedAt: Date.now() }
    await db.entries.put(updated)
    await refresh()
    setModal((current) =>
      current && current.mode === 'view' ? { ...current, entry: updated } : current,
    )
    showToast('分类改好了，下次它会记住。')
  }

  async function handleSetPin(nextPin?: string) {
    if (nextPin) {
      await setSetting('pin', nextPin)
      setPin(nextPin)
      sessionStorage.setItem('dd-unlocked', '1')
      localStorage.removeItem('metano-relock')
      showToast('密码设好了。')
    } else {
      await db.settings.delete('pin')
      setPin(undefined)
      setLocked(false)
      sessionStorage.removeItem('dd-unlocked')
      localStorage.removeItem('metano-relock')
      showToast('密码锁已关闭。')
    }
  }

  async function handleSetReminder(next: ReminderSetting) {
    await setSetting('reminder', next)
    setReminder(next)
    void scheduleReminder(next.enabled, next.time, entries.some((item) => item.date === today))
  }

  async function handleSetSound(next: boolean) {
    await setSetting('sound', next)
    setSoundEnabled(next)
    configureSound(next)
    if (next) playUiSound('toggle')
    showToast(next ? '音效开了。' : '音效关了。')
  }

  async function handleSavePlan(plan: Plan) {
    const next = plans.some((item) => item.id === plan.id)
      ? plans.map((item) => (item.id === plan.id ? plan : item))
      : [...plans, plan]
    await setSetting('plans', next)
    setPlans(next)
    playUiSound('save')
    showToast(plans.some((item) => item.id === plan.id) ? '计划改好了。' : '计划放进日历了。')
  }

  async function handleDeletePlan(id: string) {
    const next = plans.filter((item) => item.id !== id)
    await setSetting('plans', next)
    setPlans(next)
    playUiSound('delete')
    showToast('计划删掉了。')
  }

  function openTodos(focusId?: string) {
    playUiSound('open')
    setTodoFocus(focusId || null)
    setTodoOpen(true)
  }

  function openKeywords(word?: string) {
    playUiSound('open')
    setKeywordFocus(word || '')
    setKeywordOpen(true)
  }

  async function handleAddKeyword(word: string): Promise<boolean> {
    const clean = normalizeKeyword(word)
    if (!clean) return false
    if (keywords.includes(clean)) {
      showToast(`「${clean}」已经在专属词里了。`)
      return false
    }
    if (keywords.length >= MAX_KEYWORDS) {
      showToast(`最多 ${MAX_KEYWORDS} 个专属词，先删一个再加。`)
      return false
    }
    const next = [...keywords, clean]
    await setSetting('keywords', next)
    setKeywords(next)
    playUiSound('save')
    showToast(`专属词「${clean}」加好了。`)
    return true
  }

  async function handleRemoveKeyword(word: string) {
    if (!keywords.includes(word)) return
    const next = keywords.filter((item) => item !== word)
    await setSetting('keywords', next)
    setKeywords(next)
    playUiSound('delete')
    showToast(`「${word}」从专属词里删了，日记原文没动。`)
  }

  async function handleSaveTodo(todo: Todo) {
    const nextTodo = normalizeTodo(todo)
    const next = todos.some((item) => item.id === nextTodo.id)
      ? todos.map((item) => (item.id === nextTodo.id ? nextTodo : item))
      : [...todos, nextTodo]
    await setSetting('todos', next)
    setTodos(next)
    playUiSound('save')
    showToast(todos.some((item) => item.id === nextTodo.id) ? '待办改好了。' : '待办记下了。')
  }

  async function handleDeleteTodo(id: string) {
    const next = todos.filter((item) => item.id !== id)
    await setSetting('todos', next)
    setTodos(next)
    playUiSound('delete')
    showToast('这件待办删掉了。')
  }

  async function handleToggleTodo(id: string) {
    const next = todos.map((todo) => {
      if (todo.id !== id) return todo
      const done = !todo.done
      return {
        ...todo,
        done,
        completedAt: done ? Date.now() : undefined,
        updatedAt: Date.now(),
      }
    })
    await setSetting('todos', next)
    setTodos(next)
    const target = next.find((todo) => todo.id === id)
    playUiSound(target?.done ? 'check' : 'tick')
    showToast(target?.done ? '办完了，这件待办划掉了。' : '又放回待办了。')
  }

  async function handleAddPlanTag(tag: string) {
    const clean = tag.trim().slice(0, 8)
    if (!clean || planTags.includes(clean)) return
    const next = [...planTags, clean]
    await setSetting('planTags', next)
    setPlanTags(next)
    showToast(`标签「${clean}」加好了。`)
  }

  async function handleRemovePlanTag(tag: string) {
    const clean = tag.trim().slice(0, 8)
    if (!clean || !planTags.includes(clean)) return
    const next = planTags.filter((item) => item !== clean)
    await setSetting('planTags', next)
    setPlanTags(next)
    playUiSound('delete')
    showToast(`标签「${clean}」从列表里删掉了，已经建好的计划不受影响。`)
  }

  async function handleSaveEvent(event: CalendarEvent) {
    const next = events.some((item) => item.id === event.id)
      ? events.map((item) => (item.id === event.id ? event : item))
      : [...events, event]
    await setSetting('events', next)
    setEvents(next)
    playUiSound('save')
    showToast(
      event.type === 'birthday'
        ? '生日记好了，前一天和当天都会提醒你。'
        : '这个日子记在日历里了。',
    )
  }

  async function handleDeleteEvent(id: string) {
    const next = events.filter((item) => item.id !== id)
    await setSetting('events', next)
    setEvents(next)
    playUiSound('delete')
    showToast('这个日子删掉了。')
  }

  async function handleCheckInPlan(id: string, input: PlanCheckIn) {
    const date = input.date || today
    const value = input.status === 'missed' ? 0 : Math.max(0, Math.round(Number(input.value) || 0))
    const next = plans.map((plan) => {
      if (plan.id !== id) return plan
      const logs = { ...plan.logs }
      const records = { ...(plan.records || {}) }
      if (input.clear) {
        delete logs[date]
        delete records[date]
        return { ...plan, logs, records, updatedAt: Date.now() }
      }
      if (value > 0) logs[date] = value
      else delete logs[date]
      const previous = records[date]
      records[date] = {
        status: input.status,
        value,
        note: input.note?.trim() || undefined,
        mood: input.mood || undefined,
        createdAt: previous?.createdAt || Date.now(),
        updatedAt: Date.now(),
      }
      return { ...plan, logs, records, updatedAt: Date.now() }
    })
    await setSetting('plans', next)
    setPlans(next)
    playUiSound(input.clear ? 'tick' : input.status === 'missed' ? 'tick' : 'check')
    showToast(
      input.clear
        ? '撤销了今天的记录。'
        : input.status === 'done'
          ? '今天做到了，记下来了。'
          : input.status === 'partial'
            ? '记下了，做一部分也算数。'
            : '今天没做到，也如实记下了。',
    )
  }

  async function handleExport() {
    const payload = {
      app: 'Metano',
      version: 2,
      exportedAt: new Date().toISOString(),
      entries,
      plans,
      brandStory: BRAND_STORY,
      settings: { reminder, learned, planTags, events, todos, keywords },
    }
    const json = JSON.stringify(payload, null, 2)
    const fileName = `Metano-备份-${today}.json`

    if (isNative) {
      try {
        await saveBackupNative(fileName, json)
        showToast('备份已准备好，可以保存或分享。')
      } catch {
        showToast('导出没成功，再试一次。')
      }
      return
    }

    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = fileName
    a.click()
    URL.revokeObjectURL(url)
    showToast('备份已导出。')
  }

  async function handleImport(file: File) {
    try {
      const text = await file.text()
      const data = JSON.parse(text) as {
        entries?: Entry[]
        plans?: Plan[]
        settings?: {
          planTags?: string[]
          keywords?: string[]
          events?: CalendarEvent[]
          todos?: Todo[]
          birthday?: { calendar: 'solar' | 'lunar'; month: number; day: number; time?: string }
        }
      }
      const entriesRaw = Array.isArray(data.entries) ? data.entries : []
      const valid = entriesRaw.filter(
        (e) => e && typeof e.id === 'string' && typeof e.date === 'string' && e.mood && e.category,
      )
      const validPlans = (Array.isArray(data.plans) ? data.plans : [])
        .filter((p) => p && typeof p.id === 'string' && typeof p.title === 'string' && p.kind)
        .map((p) => ({
          ...p,
          logs: p.logs && typeof p.logs === 'object' ? p.logs : {},
          dailyTarget: Number(p.dailyTarget) || 1,
          reminderTime: p.reminderTime || '21:00',
          startDate: p.startDate || today,
          color: p.color || '#F2C94C',
        }))
      const validTodos = (Array.isArray(data.settings?.todos) ? data.settings.todos : [])
        .filter((todo) => todo && typeof todo.id === 'string' && typeof todo.title === 'string')
        .map((todo) => normalizeTodo(todo))
      if (valid.length === 0 && validPlans.length === 0 && validTodos.length === 0) throw new Error('empty')
      if (valid.length > 0) await db.entries.bulkPut(valid)
      if (validPlans.length > 0) {
        await setSetting('plans', validPlans)
        setPlans(validPlans)
      }
      if (validTodos.length > 0) {
        await setSetting('todos', validTodos)
        setTodos(validTodos)
      }
      const importedTags = [
        ...(Array.isArray(data.settings?.planTags) ? data.settings.planTags : []),
        ...validPlans.map((p) => p.tag || ''),
      ]
      const newTags = importedTags.map((t) => t.trim()).filter((t) => t && !planTags.includes(t))
      const mergedTags = [...new Set([...planTags, ...newTags])]
      if (newTags.length > 0) {
        await setSetting('planTags', mergedTags)
        setPlanTags(mergedTags)
      }
      const importedKeywords = Array.isArray(data.settings?.keywords)
        ? data.settings.keywords
            .filter((word): word is string => typeof word === 'string')
            .map((word) => normalizeKeyword(word))
            .filter(Boolean)
        : []
      const mergedKeywords = [...new Set([...keywords, ...importedKeywords])].slice(0, MAX_KEYWORDS)
      const addedKeywords = mergedKeywords.filter((word) => !keywords.includes(word))
      if (addedKeywords.length > 0) {
        await setSetting('keywords', mergedKeywords)
        setKeywords(mergedKeywords)
      }
      const importedEvents = (Array.isArray(data.settings?.events) ? data.settings.events : [])
        .filter(
          (event) =>
            event &&
            typeof event.id === 'string' &&
            typeof event.title === 'string' &&
            (event.type === 'birthday' || event.type === 'anniversary' || event.type === 'special') &&
            (event.calendar === 'solar' || event.calendar === 'lunar') &&
            Number(event.month) >= 1 &&
            Number(event.month) <= 12 &&
            Number(event.day) >= 1 &&
            Number(event.day) <= 30,
        )
        .map((event) => ({
          ...event,
          month: Math.round(Number(event.month)),
          day: Math.round(Number(event.day)),
          reminderTime: event.reminderTime || '09:00',
          repeat: event.repeat === 'once' ? 'once' : 'yearly',
        })) as CalendarEvent[]
      const importedBirthday = data.settings?.birthday
      const migratedLegacy =
        importedBirthday &&
        importedBirthday.calendar &&
        Number(importedBirthday.month) >= 1 &&
        Number(importedBirthday.month) <= 12 &&
        Number(importedBirthday.day) >= 1 &&
        Number(importedBirthday.day) <= 30
          ? [
              birthdayToEvent({
                calendar: importedBirthday.calendar,
                month: Math.round(Number(importedBirthday.month)),
                day: Math.round(Number(importedBirthday.day)),
                time: importedBirthday.time || '09:00',
              }),
            ]
          : []
      if (importedEvents.length > 0 || migratedLegacy.length > 0) {
        const merged = [...events]
        for (const event of [...importedEvents, ...migratedLegacy]) {
          if (!merged.some((item) => item.id === event.id)) merged.push(event)
        }
        await setSetting('events', merged)
        setEvents(merged)
      }
      await db.settings.delete('reports')
      setReports({})
      await refresh()
      showToast(`导入了 ${valid.length} 篇日记${validPlans.length ? `、${validPlans.length} 个计划` : ''}${validTodos.length ? `、${validTodos.length} 个待办` : ''}。`)
    } catch {
      showToast('导入失败，这个文件不是 Metano 的备份。')
    }
  }

  async function handleClear() {
    await db.entries.clear()
    await db.settings.delete('plans')
    await db.settings.delete('planTags')
    await db.settings.delete('todos')
    await db.settings.delete('keywords')
    await db.settings.delete('keywordsSeed')
    await db.settings.delete('reports')
    setPlans([])
    setPlanTags([])
    setTodos([])
    setKeywords([...DEFAULT_KEYWORDS])
    setReports({})
    await refresh()
    setModal(null)
    showToast('日记、计划和待办都清空了。')
  }

  function unlock() {
    sessionStorage.setItem('dd-unlocked', '1')
    localStorage.removeItem('metano-relock')
    playUiSound('unlock')
    setLocked(false)
  }

  async function forgotPin() {
    await db.settings.delete('pin')
    setPin(undefined)
    unlock()
    showToast('密码已重置，日记都还在。')
  }

  if (!loaded) {
    return (
      <div className="app loading-screen">
        <div className="loading-faces">
          <span />
          <span />
          <span />
        </div>
      </div>
    )
  }

  if (coverVisible) {
    return <WelcomeCover onEnter={() => setCoverVisible(false)} />
  }

  if (locked && pin) {
    return <LockScreen pin={pin} onUnlock={unlock} onForgot={forgotPin} />
  }

  if (quoteOpen) {
    return (
      <DailyQuoteCard
        quote={dailyQuoteFor(today)}
        date={today}
        onClose={() => {
          localStorage.setItem('metano-daily-quote', today)
          setQuoteOpen(false)
        }}
      />
    )
  }

  return (
    <div className="app" data-tab-motion={tabMotion}>
      {tab === 'today' && (
        <HomePage
          today={today}
          entry={todayEntry}
          todayCount={todayEntries.length}
          entries={entries}
          todos={todos}
          reminderDue={reminderDue}
          onDismissReminder={() => {
            localStorage.setItem('dd-reminder-dismissed', today)
            setReminderDue(false)
          }}
          onStart={startToday}
          onOpen={(entry) => setModal({ mode: 'view', date: entry.date, entry })}
          onOpenTodos={() => openTodos()}
          onToggleTodo={handleToggleTodo}
          onBackfillYesterday={backfillYesterday}
          celebrate={justSaved === today}
          orbitMoods={prefs.orbitMoods}
        />
      )}

      {tab === 'calendar' && (
        <CalendarPage
          entries={entries}
          plans={plans}
          planTags={planTags}
          events={events}
          today={today}
          reports={reports}
          planCenterSignal={planCenterSignal}
          onOpenDay={openDay}
          onOpenEntry={(entry) => setModal({ mode: 'view', date: entry.date, entry })}
          onSavePlan={handleSavePlan}
          onDeletePlan={handleDeletePlan}
          onAddPlanTag={handleAddPlanTag}
          onRemovePlanTag={handleRemovePlanTag}
          onCheckInPlan={handleCheckInPlan}
          onSaveEvent={handleSaveEvent}
          onDeleteEvent={handleDeleteEvent}
        />
      )}

      {tab === 'review' && (
        <ReviewPage
          entries={entries}
          plans={plans}
          todos={todos}
          keywords={keywords}
          today={today}
          onOpenEntry={(entry) => setModal({ mode: 'view', date: entry.date, entry })}
          onNewReview={startReview}
          onOpenTodos={() => openTodos()}
          onOpenKeywords={() => openKeywords()}
          onOpenPlans={openPlanCenter}
        />
      )}

      {tab === 'search' && (
        <SearchPage
          entries={entries}
          plans={plans}
          todos={todos}
          keywords={keywords}
          today={today}
          onOpenEntry={(entry) => setModal({ mode: 'view', date: entry.date, entry })}
          onOpenTodo={(id) => openTodos(id)}
          onToggleTodo={handleToggleTodo}
          onOpenPlans={openPlanCenter}
        />
      )}

      {tab === 'settings' && (
        <SettingsPage
          entries={entries}
          pin={pin}
          reminder={reminder}
          soundEnabled={soundEnabled}
          onSetPin={handleSetPin}
          onSetReminder={handleSetReminder}
          onSetSound={handleSetSound}
          onExport={handleExport}
          onImport={handleImport}
          onClear={handleClear}
        />
      )}

      <nav className="tabbar">
        {TABS.map((item) => (
          <button
            type="button"
            key={item.id}
            className={`tab-item ${tab === item.id ? 'active' : ''}`}
            onClick={() => switchTab(item.id)}
          >
            <Icon name={item.icon} size={22} />
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      <TodoPanel
        open={todoOpen}
        todos={todos}
        today={today}
        focusId={todoFocus}
        onFocusConsumed={() => setTodoFocus(null)}
        onClose={() => {
          setTodoOpen(false)
          setTodoFocus(null)
        }}
        onSave={handleSaveTodo}
        onDelete={handleDeleteTodo}
        onToggle={handleToggleTodo}
      />

      <KeywordPanel
        open={keywordOpen}
        keywords={keywords}
        entries={entries}
        initialKeyword={keywordFocus}
        onClose={() => {
          setKeywordOpen(false)
          setKeywordFocus('')
        }}
        onOpenEntry={(entry) => setModal({ mode: 'view', date: entry.date, entry })}
        onAddKeyword={handleAddKeyword}
        onRemoveKeyword={handleRemoveKeyword}
      />

      <Modal open={modal?.mode === 'view'} onClose={() => setModal(null)}>
        {modal?.entry && (
          <EntryDetail
            key={modal.entry.id}
            entry={modal.entry}
            motion={modal.motion || 'none'}
            pageIndex={detailIndex + 1}
            pageTotal={entries.length}
            hasPrev={detailIndex >= 0 && detailIndex < entries.length - 1}
            hasNext={detailIndex > 0}
            onFlip={flipDetail}
            onClose={() => setModal(null)}
            onEdit={() => setModal({ mode: 'edit', date: modal.date, entry: modal.entry })}
            onDelete={() => handleDelete(modal.entry!)}
            onCategoryChange={(l1, l2) => handleCategoryChange(modal.entry!, l1, l2)}
          />
        )}
      </Modal>

      <Modal open={modal?.mode === 'new' || modal?.mode === 'edit'} onClose={() => setModal(null)}>
        {modal && (modal.mode === 'new' || modal.mode === 'edit') && (
          <Composer
            date={modal.date}
            initial={modal.entry}
            initialKind={modal.entryKind}
            learned={learned}
            presetMood={modal.presetMood}
            dayEntryCount={entries.filter((item) => item.date === modal.date).length}
            onSave={handleSave}
            onCancel={() => setModal(null)}
          />
        )}
      </Modal>

      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}
