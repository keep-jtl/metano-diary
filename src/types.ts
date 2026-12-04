/** 心情 id 会随表情库扩展，核心 8 个与“更多”里的扩展心情共用同一类型。 */
export type MoodId = string

export interface Category {
  l1: string
  l2?: string
  auto: boolean
}

export interface EntryPlace {
  label: string
  lat?: number
  lng?: number
}

export interface EntryAudio {
  dataUrl: string
  duration: number
  mime: string
}

/** 一条记录是日常日记，还是单独写下的复盘；旧数据缺省按日记处理。 */
export type EntryKind = 'diary' | 'review'

export interface Entry {
  id: string
  date: string
  mood: MoodId
  /** 旧日记没有这个字段，读取时按日记处理 */
  kind?: EntryKind
  text: string
  /** 正文之外的补充，比如给这一条留个备注 */
  note?: string
  progress?: string
  photos: string[]
  place?: EntryPlace
  audio?: EntryAudio
  category: Category
  createdAt: number
  updatedAt: number
}

export interface LearnedCategory {
  l1: string
  l2?: string
}

export interface ReminderSetting {
  enabled: boolean
  time: string
}

export type BirthdayCalendar = 'solar' | 'lunar'

export type CalendarEventType = 'birthday' | 'anniversary' | 'special'
export type EventRepeat = 'yearly' | 'once'

/** 日历里记下的生日、纪念日和特别的日子。 */
export interface CalendarEvent {
  id: string
  type: CalendarEventType
  title: string
  calendar: BirthdayCalendar
  month: number
  day: number
  /** 仅一次的事件用这个年份；每年重复的事件可以为空 */
  year?: number
  repeat: EventRepeat
  reminder: boolean
  reminderTime: string
  createdAt: number
}

export interface BirthdaySetting {
  /** solar=按新历（公历）记，lunar=按农历记 */
  calendar: BirthdayCalendar
  month: number
  day: number
  /** 当天和提前一天发祝福的时间，默认 09:00 */
  time: string
}

export type PlanKind = 'reading' | 'habit'
export type PlanFrequency = 'daily' | 'weekly' | 'custom'
export type PlanLogStatus = 'done' | 'partial' | 'missed'
export type PlanPreset =
  | 'book'
  | 'fitness'
  | 'early'
  | 'diet'
  | 'fatloss'
  | 'running'
  | 'discipline'
  | 'other'

export type ReportKind = 'month' | 'year' | 'event'

export interface ReportMood {
  id: MoodId
  label: string
  color: string
  count: number
  percent: number
}

export interface ReportMonthPoint {
  month: number
  total: number
  score: number
}

export interface ReportSection {
  title: string
  body: string
}

/** 已经收好的一页回顾；生成后就不再因为改日记而变来变去。 */
export interface ReportSnapshot {
  id: string
  kind: ReportKind
  kicker: string
  title: string
  headline: string
  intro: string
  periodStart: string
  periodEnd: string
  periodLabel: string
  generatedAt: number
  total: number
  days: number
  score: number
  positivePercent: number
  neutralPercent: number
  negativePercent: number
  top: ReportMood[]
  months?: ReportMonthPoint[]
  quote?: string
  sections: ReportSection[]
  eventType?: CalendarEventType
  eventTitle?: string
}

export interface PlanLog {
  /** 当天这件事做到哪一步：做到 / 做了一部分 / 今天没做到 */
  status: PlanLogStatus
  /** 数量记录；习惯类计划通常为 1，没做到为 0 */
  value: number
  /** 像日记一样写下今天做得怎么样 */
  note?: string
  /** 做这件事时的心情，可选；搜索时也按心情优先 */
  mood?: MoodId
  createdAt: number
  updatedAt: number
}

export interface Plan {
  id: string
  title: string
  kind: PlanKind
  frequency?: PlanFrequency
  preset?: PlanPreset
  tag?: string
  /** 自定义标签：具体方向，比如“英语、专业课” */
  tagDomain?: string
  /** 自定义标签：具体做什么，比如“单词、语法” */
  tagDetail?: string
  /** 自定义标签：做到什么程度算完成 */
  tagGoal?: string
  /** 自定义标签是智能识别出来的，不再走三问 */
  tagSmart?: boolean
  /** 计划背后的身份：想成为什么样的人，例如“一个把时间留给长期的人” */
  identity?: string
  /** 为什么开始这件事；详情页在动摇时展示 */
  why?: string
  /** 为了它愿意少做什么，例如“刷视频、熬夜” */
  tradeoff?: string
  /** 一天里的建议时段，例如 早上 / 饭后 / 睡前；只做展示，不改变计数方式 */
  slots?: string[]
  total?: number
  dailyTarget: number
  minutes?: number
  weeklyTarget?: number
  intervalDays?: number
  reminderDays?: number[]
  unit: string
  /** 健身/自律类：每天（或每次）做几组，每组几个 */
  reps?: number
  /** 早睡早起类：目标睡觉、起床时间 */
  sleepTime?: string
  wakeTime?: string
  /** 控制饮食类：每餐几分饱 */
  fullness?: string
  color: string
  reminderEnabled: boolean
  reminderTime: string
  startDate: string
  /** 旧版打卡：日期 -> 数量；保留用于兼容与进度计算 */
  logs: Record<string, number>
  /** 新版每日计划记录：日期 -> 完成状态、备注和当天心情 */
  records?: Record<string, PlanLog>
  createdAt: number
  updatedAt: number
}

export interface PlanCheckIn {
  /** 默认今天；计划本里只记录今天 */
  date?: string
  status: PlanLogStatus
  value: number
  note?: string
  mood?: MoodId
  /** 撤销当天记录（只给快捷打卡用） */
  clear?: boolean
}

/** 一件要办的事。日期、时间、备注都可选；旧数据没有这些字段也能正常显示。 */
export interface Todo {
  id: string
  title: string
  note?: string
  /** 截止日期 YYYY-MM-DD；不填就是“随时” */
  dueDate?: string
  /** 截止时间 HH:mm；不填就只按日期提醒 */
  dueTime?: string
  reminder: boolean
  done: boolean
  completedAt?: number
  createdAt: number
  updatedAt: number
}

export interface AppSettings {
  pin?: string
  reminder?: ReminderSetting
  sound?: boolean
  learned?: Record<string, LearnedCategory>
  plans?: Plan[]
  planTags?: string[]
  birthday?: BirthdaySetting
  events?: CalendarEvent[]
  reports?: Record<string, ReportSnapshot>
  todos?: Todo[]
  keywords?: string[]
  keywordsSeed?: number
}

export type TabId = 'today' | 'calendar' | 'review' | 'search' | 'settings'
