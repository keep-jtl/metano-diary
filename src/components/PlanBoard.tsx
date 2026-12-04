import { useEffect, useState } from 'react'
import type {
  MoodId,
  Plan,
  PlanCheckIn,
  PlanFrequency,
  PlanLogStatus,
  PlanPreset,
} from '../types'
import {
  PLAN_COLORS,
  PLAN_WEEKDAYS,
  planComplete,
  planDaysDone,
  planDoneToday,
  planFrequency,
  planLogFor,
  planPercent,
  planReadingUnit,
  planReminderDays,
  planReminderLabel,
  planStatusOn,
  planSubtitle,
  planTargetDate,
  planWeek,
  planWeekCount,
  planWeeklyDone,
} from '../lib/plans'
import { newId } from '../lib/db'
import { dateKey } from '../lib/dates'
import { MOODS } from '../lib/moods'
import { pushBackHandler } from '../lib/backButton'
import { suggestPlan, type PlanSuggestion } from '../lib/planSense'
import { PlanCenter } from './PlanCenter'
import { PlanDetail } from './PlanDetail'
import { Modal } from './Modal'
import { MoodFace } from './MoodFace'
import { Icon } from './Icon'

const PRESETS: { id: PlanPreset; label: string; minutes: number; tip: string }[] = [
  { id: 'book', label: '看书', minutes: 0, tip: '按章数推进' },
  { id: 'fitness', label: '健身', minutes: 0, tip: '几组 · 每组几个' },
  { id: 'early', label: '早睡早起', minutes: 0, tip: '几点睡 · 几点起' },
  { id: 'diet', label: '控制饮食', minutes: 0, tip: '每天几餐' },
  { id: 'fatloss', label: '减脂', minutes: 30, tip: '每天多少分钟' },
  { id: 'running', label: '跑步', minutes: 20, tip: '每天多少分钟' },
  { id: 'discipline', label: '自律', minutes: 0, tip: '几组动作 · 每组几个' },
  { id: 'other', label: '其他', minutes: 0, tip: '自定义目标' },
]

const PRESET_LABELS: Record<PlanPreset, string> = {
  book: '看书',
  fitness: '健身',
  early: '早睡早起',
  diet: '控制饮食',
  fatloss: '减脂',
  running: '跑步',
  discipline: '自律',
  other: '其他',
}

type TagCategory = 'learning' | 'work' | 'fitness' | 'creative' | 'generic'

type TagMetric = {
  unit: string
  dailyTarget: number
  total?: number
  dailyLabel: string
  totalLabel: string
  hint: string
}

type TagGuide = {
  q1: string
  q2: (first: string) => string
  q3: (first: string, second: string) => string
  p1: string
  p2: string
  p3: string
}

function tagCategoryFor(raw: string): TagCategory {
  const tag = raw.trim()
  const has = (words: string[]) => words.some((word) => tag.includes(word))

  if (has(['学习', '复习', '备考', '考试', '背', '课', '读书', '阅读', '英语', '单词', '编程', '算法', '数学', '刷题', '论文'])) {
    return 'learning'
  }
  if (has(['工作', '项目', '求职', '面试', '实习', '副业', '创业', '业务', '简历'])) {
    return 'work'
  }
  if (has(['健身', '运动', '跑步', '减脂', '增肌', '瑜伽', '拉伸', '俯卧撑', '深蹲', '核心', '体能', '游泳', '骑行'])) {
    return 'fitness'
  }
  if (has(['写作', '画画', '绘画', '吉他', '练琴', '摄影', '剪辑', '手工', '书法', '音乐', '乐器'])) {
    return 'creative'
  }
  return 'generic'
}

function tagGuideFor(raw: string): TagGuide {
  const tag = raw.trim()
  const category = tagCategoryFor(tag)

  if (category === 'learning') {
    return {
      q1: `「${tag}」主要想学哪个方向？`,
      q2: (first) => (first ? `在「${first}」里，这次最想先学哪一块？` : '这次最想先学哪一块？'),
      q3: (_first, second) =>
        second ? `为了「${second}」，做到什么程度算这轮完成？` : '做到什么程度算这轮完成？',
      p1: '比如：英语、专业课、办公软件',
      p2: '比如：单词、语法、做练习',
      p3: '比如：能独立完成一套练习',
    }
  }

  if (category === 'work') {
    return {
      q1: `「${tag}」具体指哪件事？`,
      q2: (first) => (first ? `在「${first}」里，最想先推进哪一步？` : '最想先推进哪一步？'),
      q3: (_first, second) =>
        second ? `「${second}」做到什么程度，算这件事完成？` : '做到什么程度算这件事完成？',
      p1: '比如：找工作、做项目、副业',
      p2: '比如：改简历、理清方案、先做第一版',
      p3: '比如：完成一版、拿到一次反馈',
    }
  }

  if (category === 'fitness') {
    return {
      q1: `「${tag}」主要练什么？`,
      q2: (first) => (first ? `练「${first}」这次最想改善什么？` : '这次最想改善什么？'),
      q3: (_first, second) =>
        second ? `改善到「${second}」什么程度，算这轮练到位？` : '练到什么程度算这轮到位？',
      p1: '比如：减脂、体能、体态',
      p2: '比如：力量、耐力、动作标准',
      p3: '比如：能标准完成 3 组',
    }
  }

  if (category === 'creative') {
    return {
      q1: `「${tag}」具体想练哪一门？`,
      q2: (first) => (first ? `在「${first}」里，这次最想先练哪一块？` : '这次最想先练哪一块？'),
      q3: (_first, second) =>
        second ? `练到「${second}」什么程度，算这轮完成？` : '练到什么程度算这轮完成？',
      p1: '比如：吉他、写作、摄影',
      p2: '比如：和弦转换、写开头、构图',
      p3: '比如：能完整弹一首歌',
    }
  }

  return {
    q1: `「${tag}」具体指什么？`,
    q2: (first) => (first ? `在「${first}」里，这次最想先做哪一块？` : '这次最想先做哪一块？'),
    q3: (_first, second) =>
      second ? `做到「${second}」什么程度，算这轮完成？` : '做到什么程度算这轮完成？',
    p1: '比如：整理房间、学做菜、养花',
    p2: '比如：先收桌面、先学一道菜、先换盆',
    p3: '比如：能连续做 20 分钟',
  }
}

/**
 * 把标签和三问答案翻译成计划可直接使用的计量方式。
 * 只在用户至少回答了一问后应用，全部跳过时保留原来的“次”。
 */
function tagMetricFor(plan: Pick<Plan, 'tag' | 'tagDomain' | 'tagDetail' | 'tagGoal'>): TagMetric | null {
  if (!plan.tag) return null
  const text = [plan.tag, plan.tagDomain, plan.tagDetail, plan.tagGoal].filter(Boolean).join(' ')
  const has = (pattern: RegExp) => pattern.test(text)
  const category = tagCategoryFor(plan.tag)
  const metric = (
    unit: string,
    dailyTarget: number,
    total: number | undefined,
    dailyLabel: string,
    totalLabel: string,
    hint: string,
  ): TagMetric => ({ unit, dailyTarget, total, dailyLabel, totalLabel, hint })

  if (category === 'learning') {
    if (has(/章|书|阅读/)) {
      return metric('章', 1, 20, '每天看多少章', '一共看多少章', '按章数记，填了总章数会显示读完百分比。')
    }
    if (has(/页/)) {
      return metric('页', 10, 300, '每天看多少页', '一共看多少页', '按页数记，填了总页数会显示读完百分比。')
    }
    if (has(/单词/)) {
      return metric('个', 20, 300, '每天记多少个', '一共记多少个', '按个数记，填了总量会显示学习进度。')
    }
    if (has(/题|练习|试卷|刷题/)) {
      return metric('题', 10, 200, '每天做多少题', '一共做多少题', '按题数记，填了总题数会显示刷题进度。')
    }
    if (has(/课|节|章|视频|教程/)) {
      return metric('节', 1, 30, '每天学几节', '一共学多少节', '按课程节数记，填了总节数会显示课程进度。')
    }
    return metric('分钟', 30, 600, '每天学多少分钟', '一共学多少分钟', '按分钟记，填了总时长会显示学习进度。')
  }

  if (category === 'work') {
    if (has(/简历|投递/)) {
      return metric('份', 2, 20, '每天投几份', '一共投几份', '按份数记，填了总份数会显示投递进度。')
    }
    if (has(/面试/)) {
      return metric('次', 1, 10, '每天准备几次', '一共准备几次', '按次数记，填了总次数会显示准备进度。')
    }
    if (has(/项目|方案|代码|开发|上线|设计/)) {
      return metric('小时', 2, 60, '每天投入多少小时', '一共投入多少小时', '按小时记，填了总时长会显示项目进度。')
    }
    return metric('分钟', 30, 600, '每天投入多少分钟', '一共投入多少分钟', '按分钟记，填了总时长会显示推进进度。')
  }

  if (category === 'fitness') {
    if (has(/跑步|走路|有氧|减脂|骑行|游泳/)) {
      return metric('分钟', 20, 400, '每天练多少分钟', '一共练多少分钟', '按分钟记，填了总时长会显示运动进度。')
    }
    if (has(/瑜伽|拉伸|体态/)) {
      return metric('分钟', 15, 300, '每天练多少分钟', '一共练多少分钟', '按分钟记，填了总时长会显示练习进度。')
    }
    return metric('组', 3, 100, '每天做几组', '一共做多少组', '按组数记，填了总组数会显示训练进度。')
  }

  if (category === 'creative') {
    if (has(/写作|文章|小说|文案/)) {
      return metric('字', 300, 9000, '每天写多少字', '一共写多少字', '按字数记，填了总字数会显示写作进度。')
    }
    if (has(/摄影|拍照/)) {
      return metric('张', 5, 100, '每天拍多少张', '一共拍多少张', '按张数记，填了总张数会显示拍摄进度。')
    }
    if (has(/画画|绘画|插画/)) {
      return metric('张', 1, 30, '每天画多少张', '一共画多少张', '按张数记，填了总张数会显示练习进度。')
    }
    if (has(/吉他|琴|音乐|乐器/)) {
      return metric('分钟', 30, 600, '每天练多少分钟', '一共练多少分钟', '按分钟记，填了总时长会显示练习进度。')
    }
    return metric('分钟', 30, 600, '每天练多少分钟', '一共练多少分钟', '按分钟记，填了总时长会显示练习进度。')
  }

  return null
}

function customMetricCopy(unit: string, tag?: string): { daily: string; total: string } {
  const category = tag ? tagCategoryFor(tag) : 'generic'
  if (unit === '页') {
    return { daily: category === 'learning' ? '每天看多少页' : '每天多少页', total: '一共多少页' }
  }
  if (unit === '章') {
    return { daily: category === 'learning' ? '每天看多少章' : '每天多少章', total: '一共多少章' }
  }
  if (unit === '节') {
    return { daily: category === 'learning' ? '每天学几节' : '每天几节', total: '一共多少节' }
  }
  if (unit === '组') {
    return { daily: '每天做几组', total: '一共多少组' }
  }
  if (unit === '分钟') {
    const daily =
      category === 'learning'
        ? '每天学多少分钟'
        : category === 'work'
          ? '每天投入多少分钟'
          : '每天练多少分钟'
    const total =
      category === 'learning'
        ? '一共学多少分钟'
        : category === 'work'
          ? '一共投入多少分钟'
          : '一共练多少分钟'
    return { daily, total }
  }
  if (unit === '小时') {
    return {
      daily: category === 'work' ? '每天投入多少小时' : '每天多少小时',
      total: category === 'work' ? '一共投入多少小时' : '一共多少小时',
    }
  }
  if (unit === '题') return { daily: '每天做多少题', total: '一共做多少题' }
  if (unit === '个') {
    return {
      daily: category === 'learning' ? '每天记多少个' : '每天多少个',
      total: category === 'learning' ? '一共记多少个' : '一共多少个',
    }
  }
  if (unit === '字') return { daily: '每天写多少字', total: '一共写多少字' }
  if (unit === '张') {
    const action = tag && /画|绘/.test(tag) ? '画' : tag && /摄影|拍照/.test(tag) ? '拍' : ''
    return { daily: `每天${action}多少张`, total: `一共${action}多少张` }
  }
  if (unit === '份') return { daily: '每天投几份', total: '一共投几份' }
  return { daily: '每天做到多少', total: '总共目标（可不填）' }
}

function withTagMetricDefaults(plan: Plan): Plan {
  if (!plan.tag || tagGuideStepFor(plan) < 4) return plan
  if (plan.tagSmart) return plan
  if ((plan.unit || '次') !== '次' || Number(plan.dailyTarget) !== 1 || plan.total) return plan
  const metric = tagMetricFor(plan)
  if (!metric) return plan
  return { ...plan, unit: metric.unit, dailyTarget: metric.dailyTarget, total: metric.total }
}

function tagGuideStepFor(plan: Pick<Plan, 'tag' | 'tagDomain' | 'tagDetail' | 'tagGoal' | 'tagSmart'>): number {
  if (!plan.tag) return 1
  if (plan.tagSmart) return 4
  const answers = [plan.tagDomain, plan.tagDetail, plan.tagGoal]
  if (answers.every((value) => Boolean(value?.trim()))) return 4
  const missing = answers.findIndex((value) => !value?.trim())
  return missing + 1
}

function freshPlan(today: string): Plan {
  return {
    id: newId(),
    title: '',
    kind: 'habit',
    frequency: 'daily',
    preset: 'other',
    dailyTarget: 1,
    minutes: undefined,
    weeklyTarget: 3,
    intervalDays: 2,
    reminderDays: [1, 3, 5],
    unit: '次',
    reps: undefined,
    sleepTime: '23:00',
    wakeTime: '07:00',
    fullness: '七分饱',
    identity: '',
    why: '',
    tradeoff: '',
    color: PLAN_COLORS[0],
    reminderEnabled: true,
    reminderTime: '21:00',
    startDate: today,
    logs: {},
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }
}

function normalizePlan(plan: Plan): Plan {
  return {
    ...plan,
    logs: { ...plan.logs },
    frequency: planFrequency(plan),
    preset: plan.preset || (plan.kind === 'reading' ? 'book' : 'other'),
    dailyTarget: Math.max(1, Number(plan.dailyTarget) || 1),
    weeklyTarget: plan.weeklyTarget ?? 3,
    intervalDays: plan.intervalDays ?? 2,
    reminderDays: planReminderDays(plan),
    reps: plan.reps ? Math.max(1, Number(plan.reps)) : undefined,
    slots: Array.isArray(plan.slots)
      ? plan.slots.map((slot) => String(slot).trim()).filter(Boolean).slice(0, 6)
      : undefined,
    tagSmart: plan.tagSmart ? true : undefined,
    identity: plan.identity?.trim() || undefined,
    why: plan.why?.trim() || undefined,
    tradeoff: plan.tradeoff?.trim() || undefined,
    sleepTime: plan.sleepTime || '23:00',
    wakeTime: plan.wakeTime || '07:00',
    fullness: plan.fullness || '七分饱',
  }
}

export function PlanBoard({
  plans,
  planTags,
  today,
  openSignal,
  onSave,
  onDelete,
  onAddTag,
  onRemoveTag,
  onCheckIn,
}: {
  plans: Plan[]
  planTags: string[]
  today: string
  openSignal?: number
  onSave: (plan: Plan) => void | Promise<void>
  onDelete: (id: string) => void | Promise<void>
  onAddTag: (tag: string) => void | Promise<void>
  onRemoveTag: (tag: string) => void | Promise<void>
  onCheckIn: (id: string, input: PlanCheckIn) => void | Promise<void>
}) {
  const [centerOpen, setCenterOpen] = useState(false)
  const [detailId, setDetailId] = useState<string | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [editor, setEditor] = useState<Plan | null>(null)
  const [editorOpen, setEditorOpen] = useState(false)
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [presetOpen, setPresetOpen] = useState(false)
  const [tagOpen, setTagOpen] = useState(false)
  const [tagDraft, setTagDraft] = useState('')
  const [tagError, setTagError] = useState('')
  const [tagGuideStep, setTagGuideStep] = useState(1)
  const [checking, setChecking] = useState<Plan | null>(null)
  const [checkValue, setCheckValue] = useState('')
  const [checkStatus, setCheckStatus] = useState<PlanLogStatus>('done')
  const [checkNote, setCheckNote] = useState('')
  const [checkMood, setCheckMood] = useState<MoodId | undefined>(undefined)
  const [checkDate, setCheckDate] = useState(today)
  const [checkOpen, setCheckOpen] = useState(false)

  useEffect(() => {
    if (!centerOpen && !detailOpen) return
    return pushBackHandler(() => {
      if (checkOpen) {
        setCheckOpen(false)
        return true
      }
      if (editorOpen) {
        setEditorOpen(false)
        return true
      }
      if (detailOpen) {
        setDetailOpen(false)
        return true
      }
      setCenterOpen(false)
      return true
    })
  }, [centerOpen, detailOpen, checkOpen, editorOpen])

  useEffect(() => {
    if (openSignal) setCenterOpen(true)
  }, [openSignal])

  function resetTagInput() {
    setTagOpen(false)
    setTagDraft('')
    setTagError('')
  }

  function openNew() {
    setEditor(freshPlan(dateKey()))
    setError('')
    setConfirmDelete(false)
    setPresetOpen(false)
    setTagGuideStep(1)
    resetTagInput()
    setEditorOpen(true)
  }

  function openEdit(plan: Plan) {
    const next = withTagMetricDefaults(normalizePlan(plan))
    setEditor(next)
    setError('')
    setConfirmDelete(false)
    setPresetOpen(false)
    setTagGuideStep(tagGuideStepFor(next))
    resetTagInput()
    setEditorOpen(true)
  }

  function openDetail(plan: Plan) {
    setDetailId(plan.id)
    setDetailOpen(true)
  }

  function patchEditor(patch: Partial<Plan>) {
    setEditor((current) => (current ? { ...current, ...patch } : current))
  }

  function countValue(raw: string) {
    const digits = raw.replace(/[^\d]/g, '')
    return digits === '' ? 0 : Number(digits)
  }

  function setFrequency(frequency: PlanFrequency) {
    patchEditor({
      frequency,
      ...(frequency === 'daily' ? {} : { slots: undefined }),
    })
  }

  function setReadingUnit(unit: '页' | '章') {
    if (!editor || editor.kind !== 'reading') return
    patchEditor({ unit })
  }

  function applyPreset(preset: PlanPreset) {
    if (!editor) return
    if (editor.slots || editor.tagSmart) patchEditor({ slots: undefined, tagSmart: undefined })
    const item = PRESETS.find((entry) => entry.id === preset)
    const currentTitle = editor.title.trim()
    if (preset === 'book') {
      const wasReading = editor.kind === 'reading'
      const readingUnit = wasReading ? planReadingUnit(editor) : '章'
      patchEditor({
        preset,
        tag: undefined,
        tagDomain: undefined,
        tagDetail: undefined,
        tagGoal: undefined,
        kind: 'reading',
        frequency: editor.frequency || 'daily',
        total: editor.total || 20,
        dailyTarget: wasReading ? editor.dailyTarget || 1 : 1,
        unit: readingUnit,
        minutes: undefined,
        reps: undefined,
        ...(currentTitle ? {} : { title: '看完一本书' }),
      })
    } else if (preset === 'fitness' || preset === 'discipline') {
      patchEditor({
        preset,
        tag: undefined,
        tagDomain: undefined,
        tagDetail: undefined,
        tagGoal: undefined,
        kind: 'habit',
        total: undefined,
        dailyTarget: 3,
        unit: '组',
        reps: preset === 'fitness' ? 12 : 10,
        minutes: undefined,
        ...(currentTitle ? {} : { title: PRESET_LABELS[preset] }),
      })
    } else if (preset === 'early') {
      patchEditor({
        preset,
        tag: undefined,
        tagDomain: undefined,
        tagDetail: undefined,
        tagGoal: undefined,
        kind: 'habit',
        total: undefined,
        dailyTarget: 1,
        unit: '次',
        minutes: undefined,
        reps: undefined,
        sleepTime: editor.sleepTime || '23:00',
        wakeTime: editor.wakeTime || '07:00',
        ...(currentTitle ? {} : { title: '早睡早起' }),
      })
    } else if (preset === 'diet') {
      patchEditor({
        preset,
        tag: undefined,
        tagDomain: undefined,
        tagDetail: undefined,
        tagGoal: undefined,
        kind: 'habit',
        total: undefined,
        dailyTarget: 3,
        unit: '餐',
        minutes: undefined,
        reps: undefined,
        fullness: editor.fullness || '七分饱',
        ...(currentTitle ? {} : { title: '控制饮食' }),
      })
    } else if (preset === 'running' || preset === 'fatloss') {
      patchEditor({
        preset,
        tag: undefined,
        tagDomain: undefined,
        tagDetail: undefined,
        tagGoal: undefined,
        kind: 'habit',
        total: undefined,
        dailyTarget: item?.minutes || (preset === 'running' ? 20 : 30),
        unit: '分钟',
        minutes: undefined,
        reps: undefined,
        ...(currentTitle ? {} : { title: PRESET_LABELS[preset] }),
      })
    } else {
      patchEditor({
        preset,
        tag: undefined,
        tagDomain: undefined,
        tagDetail: undefined,
        tagGoal: undefined,
        kind: 'habit',
        total: undefined,
        dailyTarget: 1,
        unit: '次',
        minutes: undefined,
        reps: undefined,
        ...(currentTitle ? {} : { title: '其他' }),
      })
    }
    setPresetOpen(false)
    resetTagInput()
  }

  function applySmartSuggestion(suggestion: PlanSuggestion, fromTag = false) {
    if (!editor) return
    const currentTitle = editor.title.trim()
    setEditor({
      ...editor,
      preset: suggestion.preset,
      kind: suggestion.kind,
      frequency: suggestion.frequency,
      total: suggestion.total,
      dailyTarget: suggestion.dailyTarget,
      unit: suggestion.unit,
      minutes: suggestion.minutes,
      reps: suggestion.reps,
      sleepTime: suggestion.sleepTime || editor.sleepTime,
      wakeTime: suggestion.wakeTime || editor.wakeTime,
      slots: suggestion.slots,
      ...(fromTag
        ? {
            tagSmart: true,
            tagDomain: undefined,
            tagDetail: undefined,
            tagGoal: undefined,
          }
        : {}),
      ...(currentTitle ? {} : { title: suggestion.title }),
    })
    setError('')
    setPresetOpen(false)
    if (fromTag) {
      setTagGuideStep(4)
      resetTagInput()
    }
  }

  function applyCustomTag(tag: string) {
    if (!editor) return
    const suggestion = suggestPlan(tag)
    if (suggestion) {
      applySmartSuggestion(suggestion, true)
      setEditor((current) => (current ? { ...current, tag } : current))
      return
    }
    const currentTitle = editor.title.trim()
    const sameTag = editor.tag === tag
    setEditor({
      ...editor,
      preset: 'other',
      tag,
      tagSmart: undefined,
      slots: undefined,
      ...(sameTag ? {} : { tagDomain: undefined, tagDetail: undefined, tagGoal: undefined }),
      kind: 'habit',
      total: undefined,
      dailyTarget: 1,
      unit: '次',
      minutes: undefined,
      reps: undefined,
      ...(currentTitle ? {} : { title: tag }),
    })
    setTagGuideStep(sameTag ? tagGuideStepFor({ ...editor, tag }) : 1)
    setPresetOpen(false)
    resetTagInput()
  }

  async function createTag() {
    const clean = tagDraft.trim().slice(0, 8)
    if (!clean) {
      setTagError('先写一个标签名。')
      return
    }
    const builtIn = PRESETS.find((preset) => preset.label === clean)
    if (builtIn) {
      setTagError('')
      applyPreset(builtIn.id)
      setTagDraft('')
      setTagOpen(false)
      return
    }
    if (planTags.includes(clean)) {
      setTagError('')
      applyCustomTag(clean)
      setTagDraft('')
      setTagOpen(false)
      return
    }
    setTagError('')
    await onAddTag(clean)
    applyCustomTag(clean)
    setTagDraft('')
    setTagOpen(false)
  }

  async function removeCustomTag(tag: string) {
    setTagError('')
    await onRemoveTag(tag)
  }

  function setTagGuideValue(value: string) {
    if (!editor) return
    if (tagGuideStep === 1) patchEditor({ tagDomain: value })
    else if (tagGuideStep === 2) patchEditor({ tagDetail: value })
    else if (tagGuideStep === 3) patchEditor({ tagGoal: value })
  }

  function advanceTagGuide() {
    if (tagGuideStep < 3) {
      setTagGuideStep(tagGuideStep + 1)
    } else {
      if (editor) {
        const answered = [editor.tagDomain, editor.tagDetail, editor.tagGoal].some((value) => Boolean(value?.trim()))
        const metric = answered ? tagMetricFor(editor) : null
        if (metric) {
          patchEditor({ unit: metric.unit, dailyTarget: metric.dailyTarget, total: metric.total })
        }
      }
      setPresetOpen(false)
      setTagGuideStep(4)
    }
  }

  function toggleReminderDay(day: number) {
    setEditor((current) => {
      if (!current) return current
      const days = planReminderDays(current)
      const next = days.includes(day) ? days.filter((value) => value !== day) : [...days, day].sort((a, b) => a - b)
      return { ...current, reminderDays: next }
    })
  }

  async function saveEditor() {
    if (!editor) return
    const title = editor.title.trim()
    if (!title) {
      setError('先给这个计划起个名字。')
      return
    }
    const frequency = planFrequency(editor)
    const readingUnit = editor.kind === 'reading' ? planReadingUnit(editor) : '页'

    if (editor.kind === 'reading') {
      if (!Number(editor.total) || Number(editor.total) < 1) {
        setError(`总${readingUnit}数要大于 0。`)
        return
      }
      if (!Number(editor.dailyTarget) || Number(editor.dailyTarget) < 1) {
        setError(frequency === 'daily' ? `每天读的${readingUnit}数要大于 0。` : `每次读的${readingUnit}数要大于 0。`)
        return
      }
    } else {
      if (!Number(editor.dailyTarget) || Number(editor.dailyTarget) < 1) {
        setError('每天做到的数量要大于 0。')
        return
      }
      if (editor.preset === 'fitness' || editor.preset === 'discipline') {
        if (!Number(editor.reps) || Number(editor.reps) < 1) {
          setError('每组个数要大于 0。')
          return
        }
      }
      if (editor.preset === 'early') {
        if (!editor.sleepTime || !editor.wakeTime) {
          setError('把睡觉和起床时间都填上。')
          return
        }
      }
      if (editor.preset === 'other' && !(editor.unit || '').trim()) {
        setError('给这个计划写一个单位，比如 个、页、章。')
        return
      }
      if (frequency === 'weekly') {
        const target = Number(editor.weeklyTarget)
        if (!target || target < 1 || target > 7) {
          setError('每周做到次数要在 1 到 7 之间。')
          return
        }
        if (editor.reminderEnabled && !(editor.reminderDays || []).length) {
          setError('每周计划至少选一天提醒，或者先关掉提醒。')
          return
        }
      }
      if (frequency === 'custom') {
        const interval = Number(editor.intervalDays)
        if (!interval || interval < 2 || interval > 30) {
          setError('自定义间隔要在 2 到 30 天之间。')
          return
        }
      }
      if (Number(editor.minutes) > 600) {
        setError('一次做到的时间不用超过 600 分钟。')
        return
      }
    }

    const preset = editor.preset || (editor.kind === 'reading' ? 'book' : 'other')
    const target = Math.max(1, Math.round(Number(editor.dailyTarget) || 1))
    const total = Number(editor.total)
    const unit =
      editor.kind === 'reading'
        ? readingUnit
        : preset === 'fitness' || preset === 'discipline'
          ? '组'
          : preset === 'diet'
            ? '餐'
            : preset === 'running' || preset === 'fatloss'
              ? '分钟'
              : preset === 'early'
                ? '次'
                : (editor.unit || '').trim() || '次'
    const next: Plan = {
      ...editor,
      title,
      frequency,
      preset,
      tag: editor.kind === 'reading' ? undefined : editor.tag?.trim() || undefined,
      tagDomain:
        editor.kind !== 'reading' && editor.tag ? editor.tagDomain?.trim() || undefined : undefined,
      tagDetail:
        editor.kind !== 'reading' && editor.tag ? editor.tagDetail?.trim() || undefined : undefined,
      tagGoal:
        editor.kind !== 'reading' && editor.tag ? editor.tagGoal?.trim() || undefined : undefined,
      identity: editor.identity?.trim() || undefined,
      why: editor.why?.trim() || undefined,
      tradeoff: editor.tradeoff?.trim() || undefined,
      total:
        editor.kind === 'reading' || (Number.isFinite(total) && total > 0)
          ? Math.max(1, Math.round(total))
          : undefined,
      dailyTarget: target,
      minutes:
        editor.kind === 'reading'
          ? undefined
          : Math.max(0, Math.round(Number(editor.minutes) || 0)) || undefined,
      reps:
        preset === 'fitness' || preset === 'discipline'
          ? Math.max(1, Math.round(Number(editor.reps) || 1))
          : undefined,
      sleepTime: preset === 'early' ? editor.sleepTime : undefined,
      wakeTime: preset === 'early' ? editor.wakeTime : undefined,
      fullness: preset === 'diet' ? editor.fullness || '七分饱' : undefined,
      weeklyTarget:
        editor.kind !== 'reading' && frequency === 'weekly'
          ? Math.max(1, Math.min(7, Math.round(Number(editor.weeklyTarget) || 3)))
          : undefined,
      intervalDays:
        editor.kind !== 'reading' && frequency === 'custom'
          ? Math.max(2, Math.min(30, Math.round(Number(editor.intervalDays) || 2)))
          : undefined,
      reminderDays: frequency === 'weekly' ? planReminderDays(editor) : undefined,
      unit,
      updatedAt: Date.now(),
    }
    await onSave(next)
    setEditorOpen(false)
  }

  function openCheck(plan: Plan, date = today) {
    const record = planLogFor(plan, date)
    const raw = Number(plan.logs[date] || 0)
    setChecking(plan)
    setCheckDate(date)
    setCheckStatus(record?.status || (raw > 0 ? 'done' : 'done'))
    setCheckValue(String(record?.value || raw || plan.dailyTarget))
    setCheckNote(record?.note || '')
    setCheckMood(record?.mood)
    setError('')
    setCheckOpen(true)
  }

  async function saveCheck() {
    if (!checking) return
    const numericCheck = checking.kind === 'reading' || Number(checking.dailyTarget) > 1
    let value = Math.max(0, Math.round(Number(checkValue) || 0))
    const unit = checking.kind === 'reading' ? planReadingUnit(checking) : checking.unit || '次'
    if (checkStatus === 'missed') {
      value = 0
    } else if (numericCheck) {
      if (value <= 0) {
        setError(
          checkStatus === 'partial'
            ? `做了一部分，也至少记 1 ${unit}；一点没做就选“今天没做到”。`
            : `至少记 1 ${unit}；如果今天没做到，选“今天没做到”。`,
        )
        return
      }
    } else {
      value = 1
    }
    await onCheckIn(checking.id, {
      date: checkDate,
      status: checkStatus,
      value,
      note: checkNote,
      mood: checkMood,
    })
    setCheckOpen(false)
    setChecking(null)
  }

  async function toggleHabit(plan: Plan) {
    const done = planDoneToday(plan, today)
    await onCheckIn(plan.id, {
      status: done ? 'missed' : 'done',
      value: done ? 0 : 1,
      clear: done,
    })
  }

  const todayDone = plans.filter((plan) => planDoneToday(plan, today)).length
  const todayPartial = plans.filter((plan) => planStatusOn(plan, today) === 'partial').length
  const editorReadingUnit =
    editor && editor.kind === 'reading' ? planReadingUnit(editor) : '页'
  const checkingUnit =
    checking && checking.kind === 'reading' ? planReadingUnit(checking) : checking?.unit || '次'
  const checkNumeric = Boolean(
    checking && (checking.kind === 'reading' || Number(checking.dailyTarget) > 1),
  )
  const totalReading = Math.max(0, Number(editor?.total) || 0)
  const dailyReading = Math.max(1, Number(editor?.dailyTarget) || 1)
  const expectedDays = totalReading > 0 ? Math.max(1, Math.ceil(totalReading / dailyReading)) : 0
  const editorFrequency = editor ? planFrequency(editor) : 'daily'
  const editorPreset = editor?.preset || (editor?.kind === 'reading' ? 'book' : 'other')
  const tagGuide = editor?.tag ? tagGuideFor(editor.tag) : null
  const titleSuggestion =
    editor && !editor.tag && (editor.preset || 'other') === 'other' ? suggestPlan(editor.title) : null
  const tagSuggestion = suggestPlan(tagDraft)
  const tagSmartSuggestion = editor?.tagSmart && editor.tag ? suggestPlan(editor.tag) : null
  const titleSuggestionApplied = Boolean(
    editor &&
      titleSuggestion &&
      editor.preset === titleSuggestion.preset &&
      editor.kind === titleSuggestion.kind &&
      Number(editor.dailyTarget) === titleSuggestion.dailyTarget &&
      (editor.unit || '次') === titleSuggestion.unit &&
      (editor.slots || []).join('|') === (titleSuggestion.slots || []).join('|'),
  )
  const tagGuideAnswers = [
    editor?.tagDomain?.trim() || '',
    editor?.tagDetail?.trim() || '',
    editor?.tagGoal?.trim() || '',
  ]
  const tagGuideValue = tagGuideStep >= 1 && tagGuideStep <= 3 ? tagGuideAnswers[tagGuideStep - 1] : ''
  const tagGuideQuestion =
    !tagGuide || tagGuideStep > 3
      ? ''
      : tagGuideStep === 1
        ? tagGuide.q1
        : tagGuideStep === 2
          ? tagGuide.q2(tagGuideAnswers[0])
          : tagGuide.q3(tagGuideAnswers[0], tagGuideAnswers[1])
  const tagGuidePlaceholder =
    !tagGuide || tagGuideStep > 3
      ? ''
      : tagGuideStep === 1
        ? tagGuide.p1
        : tagGuideStep === 2
          ? tagGuide.p2
          : tagGuide.p3
  const customMetric = editor ? customMetricCopy(editor.unit || '次', editor.tag) : null
  const customDailyLabel = customMetric
    ? editorFrequency === 'daily'
      ? customMetric.daily
      : customMetric.daily.replace(/^每天/, '每次')
    : ''
  const customTotalLabel = customMetric?.total || '总共目标（可不填）'
  const tagMetricApplied = Boolean(
    editor && ((editor.unit || '次') !== '次' || Number(editor.dailyTarget) !== 1 || Boolean(editor.total)),
  )
  const tagMetricMessage = editor
    ? editor.tagSmart
      ? '已按识别结果填好，不合适可以直接改上面的数字。'
      : tagMetricApplied
        ? `已按「${editor.tag}」改成：${editorFrequency === 'daily' ? '每天' : '每次'} ${editor.dailyTarget} ${editor.unit || '次'}${editor.slots?.length ? ` · ${editor.slots.join(' / ')}` : ''}${editor.total ? ` · 总目标 ${editor.total} ${editor.unit || '次'}` : ''}。不合适可以直接改上面的数字。`
        : '这次先按次数记；想按页、章、分钟或组来算，可以直接改上面的单位。'
    : ''

  return (
    <section className="section plan-section">
      <div className="section-head plan-head">
        <div>
          <h2>计划</h2>
          <p className="plan-kicker">不是逼自己，是给想做的事留个位置</p>
        </div>
        <div className="plan-head-actions">
          <button
            type="button"
            className="plan-book"
            onClick={() => setCenterOpen(true)}
            aria-label="打开计划本"
          >
            <Icon name="book" size={13} />
            计划本
          </button>
          <button type="button" className="plan-add" onClick={openNew} aria-label="新建计划">
            <Icon name="plus" size={14} />
            新建
          </button>
        </div>
      </div>

      {plans.length === 0 ? (
        <div className="plan-empty">
          <div className="plan-empty-faces">
            <MoodFace mood="happy" size={46} />
            <MoodFace mood="calm" size={40} />
            <MoodFace mood="excited" size={36} />
          </div>
          <div>
            <h3>把想坚持的事放进来</h3>
            <p>看书、健身、控制饮食，或者任何想慢慢做到的事。</p>
          </div>
          <button type="button" className="btn-ghost plan-empty-btn" onClick={openNew}>
            加一个计划
          </button>
        </div>
      ) : (
        <>
          <div className="plan-summary">
            <span>
              今天 <b>{todayDone}</b> / {plans.length} 个计划做到
              {todayPartial > 0 ? ` · ${todayPartial} 个做了一部分` : ''}
            </span>
            <span className="plan-summary-mark">近 7 天</span>
          </div>
          <div className="plan-list">
            {plans.map((plan) => {
              const frequency = planFrequency(plan)
              const complete = planComplete(plan)
              const weeklyDone = planWeeklyDone(plan, today)
              const status = planStatusOn(plan, today)
              const percent = planPercent(plan, today)
              const week = planWeek(plan, today)
              const weekCount = planWeekCount(plan, today)
              const cardComplete = complete || weeklyDone
              const isReading = plan.kind === 'reading'
              const hasTarget = Number(plan.dailyTarget) > 1
              const numericCheck = isReading || hasTarget
              const unit = isReading ? planReadingUnit(plan) : plan.unit || '次'
              const todayValue = Number(plan.records?.[today]?.value ?? plan.logs[today] ?? 0)
              return (
                <article
                  key={plan.id}
                  className={`plan-card ${cardComplete ? 'complete' : ''}`}
                  style={{ borderLeftColor: plan.color }}
                >
                  <div className="plan-card-top">
                    <span className="plan-color-dot" style={{ background: plan.color }} />
                    <div className="plan-title-wrap">
                      <button
                        type="button"
                        className="plan-title-button"
                        onClick={() => openDetail(plan)}
                        aria-label={`查看${plan.title}详情`}
                      >
                        {plan.title}
                        <Icon name="right" size={12} />
                      </button>
                      <p>{planSubtitle(plan)}</p>
                    </div>
                    <button
                      type="button"
                      className="plan-edit"
                      onClick={() => openEdit(plan)}
                      aria-label={`编辑${plan.title}`}
                    >
                      <Icon name="edit" size={16} />
                    </button>
                  </div>

                  {isReading || frequency === 'weekly' || Boolean(plan.total) ? (
                    <div className="plan-progress-row">
                      <div className="plan-bar">
                        <span style={{ width: `${percent}%` }} />
                      </div>
                      <span className="plan-percent">
                        {plan.total ? `${percent}%` : `${weekCount}/${plan.weeklyTarget || 3} 次`}
                      </span>
                    </div>
                  ) : (
                    <div className="plan-habit-line">
                      <span>已坚持 {planDaysDone(plan)} 天</span>
                      <span>{frequency === 'custom' ? `每 ${plan.intervalDays || 2} 天一次` : '长期'}</span>
                    </div>
                  )}

                  <div className="plan-week" aria-label="近七天完成情况">
                    {week.map((day) => (
                      <span
                        key={day.key}
                        className={`plan-week-day ${day.done ? 'done' : ''} ${
                          day.partial ? 'partial' : ''
                        } ${day.key === today ? 'today' : ''}`}
                        style={day.done || day.partial ? { background: plan.color } : undefined}
                        title={`${day.key}${day.done ? ' 已完成' : day.partial ? ' 做了一部分' : ' 未完成'}`}
                      >
                        {day.label}
                      </span>
                    ))}
                  </div>

                  <div className="plan-card-foot">
                    <div className="plan-meta">
                      <span>
                        {complete
                          ? isReading
                            ? '这本读完了'
                            : '这个目标完成了'
                          : frequency === 'weekly' && status === 'none'
                            ? weeklyDone
                              ? '本周已完成'
                              : `本周 ${weekCount} / ${plan.weeklyTarget || 3} 次`
                            : status === 'partial'
                              ? `今天做了一部分${numericCheck ? ` · ${todayValue}/${plan.dailyTarget} ${unit}` : ''}`
                              : status === 'missed'
                                ? '今天没做到'
                                : status === 'done'
                                  ? numericCheck
                                    ? `今天 ${todayValue} / ${plan.dailyTarget} ${unit}`
                                    : '今天做到了'
                                  : numericCheck
                                    ? `今天 0 / ${plan.dailyTarget} ${unit}`
                                    : '今天还没记录'}
                      </span>
                      <span className="plan-reminder-label">
                        <Icon name="bell" size={12} />
                        {planReminderLabel(plan)}
                      </span>
                    </div>
                    <button
                      type="button"
                      className={`plan-check ${status === 'done' ? 'done' : ''} ${
                        status === 'partial' ? 'partial' : ''
                      } ${status === 'missed' ? 'missed' : ''} ${cardComplete ? 'complete' : ''}`}
                      onClick={() => {
                        if (cardComplete) return
                        if (!numericCheck && status === 'none') void toggleHabit(plan)
                        else openCheck(plan)
                      }}
                      disabled={cardComplete}
                    >
                      {cardComplete
                        ? isReading
                          ? '已完成'
                          : '目标完成'
                        : status === 'done'
                          ? numericCheck
                            ? '改数量'
                            : '改一改'
                          : status === 'partial' || status === 'missed'
                            ? '改一改'
                            : numericCheck
                              ? '记录今天'
                              : '打卡'}
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        </>
      )}

      <Modal open={editorOpen} onClose={() => setEditorOpen(false)} wide>
        {editor && (
          <div className="plan-form">
            <div className="plan-form-head">
              <div>
                <p className="sheet-eyebrow">Metano · 计划</p>
                <h2>{plans.some((p) => p.id === editor.id) ? '修改计划' : '新建计划'}</h2>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setEditorOpen(false)}
                aria-label="关闭"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <label className="plan-field">
              <span>计划名字</span>
              <input
                className="plan-input"
                value={editor.title}
                onChange={(e) => patchEditor({ title: e.target.value })}
                placeholder="比如：刷牙、早睡早起"
                maxLength={32}
              />
            </label>

            {titleSuggestion && (
              <div className="plan-smart-card">
                <span className="plan-smart-icon">
                  <Icon name="sparkle" size={16} />
                </span>
                <div className="plan-smart-main">
                  <div className="plan-smart-head">
                    <b>识别到「{editor.title.trim() || titleSuggestion.title}」</b>
                    <button
                      type="button"
                      className="plan-smart-apply"
                      disabled={titleSuggestionApplied}
                      onClick={() => applySmartSuggestion(titleSuggestion)}
                    >
                      {titleSuggestionApplied ? '已套用' : '一键套用'}
                    </button>
                  </div>
                  <p>
                    {titleSuggestion.label} · {titleSuggestion.summary}
                  </p>
                  <span className="plan-smart-hint">{titleSuggestion.hint}</span>
                </div>
              </div>
            )}

            <div className="plan-purpose-block">
              <div className="plan-purpose-head">
                <div>
                  <span>为什么坚持</span>
                  <em>可不填，写给以后动摇的自己</em>
                </div>
                <span className="plan-purpose-mark">
                  <Icon name="heart" size={13} />
                  长期主义
                </span>
              </div>
              <label className="plan-field">
                <span>我想成为什么样的人</span>
                <input
                  className="plan-input"
                  value={editor.identity || ''}
                  onChange={(e) => patchEditor({ identity: e.target.value })}
                  placeholder="比如：一个把时间留给长期的人"
                  maxLength={40}
                />
              </label>
              <label className="plan-field">
                <span>为什么做这件事</span>
                <textarea
                  className="plan-input plan-purpose-textarea"
                  value={editor.why || ''}
                  onChange={(e) => patchEditor({ why: e.target.value })}
                  placeholder="比如：不想被刷视频牵着走，想用看书把注意力拿回来。"
                  maxLength={120}
                  rows={2}
                />
              </label>
              <label className="plan-field">
                <span>为了它，愿意少做什么</span>
                <input
                  className="plan-input"
                  value={editor.tradeoff || ''}
                  onChange={(e) => patchEditor({ tradeoff: e.target.value })}
                  placeholder="比如：刷视频、熬夜"
                  maxLength={40}
                />
              </label>
            </div>

            <div className="plan-frequency-block">
              <span className="plan-field-label">怎么坚持</span>
              <div className="plan-kind-switch plan-frequency-switch">
                <button
                  type="button"
                  className={editorFrequency === 'daily' ? 'on' : ''}
                  onClick={() => setFrequency('daily')}
                >
                  每天做到
                </button>
                <button
                  type="button"
                  className={editorFrequency === 'weekly' ? 'on' : ''}
                  onClick={() => setFrequency('weekly')}
                >
                  每周做到
                </button>
                <button
                  type="button"
                  className={editorFrequency === 'custom' ? 'on' : ''}
                  onClick={() => setFrequency('custom')}
                >
                  自定义时间
                </button>
              </div>
            </div>

            {editorFrequency === 'weekly' && (
              <label className="plan-field">
                <span>每周做到几次</span>
                <input
                  className="plan-input"
                  type="text"
                  inputMode="numeric"
                  min={1}
                  max={7}
                  value={Number(editor.weeklyTarget) || ''}
                  onChange={(e) => patchEditor({ weeklyTarget: countValue(e.target.value) })}
                />
              </label>
            )}

            {editorFrequency === 'custom' && (
              <label className="plan-field">
                <span>每隔几天做到一次</span>
                <input
                  className="plan-input"
                  type="text"
                  inputMode="numeric"
                  min={2}
                  max={30}
                  value={Number(editor.intervalDays) || ''}
                  onChange={(e) => patchEditor({ intervalDays: countValue(e.target.value) })}
                />
              </label>
            )}

            {editor.kind === 'reading' ? (
              <>
                <div className="plan-reading-block">
                  <span className="plan-field-label">按什么记</span>
                  <div className="plan-kind-switch plan-reading-switch">
                    <button
                      type="button"
                      className={editorReadingUnit === '章' ? 'on' : ''}
                      onClick={() => setReadingUnit('章')}
                    >
                      按章
                    </button>
                    <button
                      type="button"
                      className={editorReadingUnit === '页' ? 'on' : ''}
                      onClick={() => setReadingUnit('页')}
                    >
                      按页
                    </button>
                  </div>
                </div>
                <div className="plan-field-row">
                  <label className="plan-field">
                    <span>这本书总{editorReadingUnit}数</span>
                    <input
                      className="plan-input"
                      type="text"
                      inputMode="numeric"
                      min={1}
                      value={editor.total || ''}
                      onChange={(e) => patchEditor({ total: countValue(e.target.value) })}
                    />
                  </label>
                  <label className="plan-field">
                    <span>{editorFrequency === 'daily' ? `每天读多少${editorReadingUnit}` : `每次读多少${editorReadingUnit}`}</span>
                    <input
                      className="plan-input"
                      type="text"
                      inputMode="numeric"
                      min={1}
                      value={editor.dailyTarget || ''}
                      onChange={(e) => patchEditor({ dailyTarget: countValue(e.target.value) })}
                    />
                  </label>
                </div>
                <p className="plan-form-hint">
                  {editorFrequency === 'daily'
                    ? `按每天 ${dailyReading} ${editorReadingUnit}，大概 ${expectedDays} 天读完${
                        expectedDays > 0
                          ? `，预计 ${planTargetDate({ ...editor, total: totalReading, dailyTarget: dailyReading })}`
                          : ''
                      }`
                    : `按每次 ${dailyReading} ${editorReadingUnit}，大概 ${expectedDays} 次读完`}
                </p>
              </>
            ) : editorPreset === 'early' ? (
              <>
                <div className="plan-field-row">
                  <label className="plan-field">
                    <span>几点前睡</span>
                    <input
                      className="plan-input"
                      type="time"
                      value={editor.sleepTime || '23:00'}
                      onChange={(e) => patchEditor({ sleepTime: e.target.value })}
                    />
                  </label>
                  <label className="plan-field">
                    <span>几点起</span>
                    <input
                      className="plan-input"
                      type="time"
                      value={editor.wakeTime || '07:00'}
                      onChange={(e) => patchEditor({ wakeTime: e.target.value })}
                    />
                  </label>
                </div>
                <p className="plan-form-hint">
                  到点只提醒一次，做到了就打卡。比起“必须睡着”，先把灯关掉也算开始。
                </p>
              </>
            ) : editorPreset === 'fitness' || editorPreset === 'discipline' ? (
              <>
                <div className="plan-field-row">
                  <label className="plan-field">
                    <span>{editorFrequency === 'daily' ? '每天做几组' : '每次做几组'}</span>
                    <input
                      className="plan-input"
                      type="text"
                      inputMode="numeric"
                      min={1}
                      max={99}
                      value={editor.dailyTarget || ''}
                      onChange={(e) => patchEditor({ dailyTarget: countValue(e.target.value) })}
                    />
                  </label>
                  <label className="plan-field">
                    <span>每组几个</span>
                    <input
                      className="plan-input"
                      type="text"
                      inputMode="numeric"
                      min={1}
                      max={999}
                      value={editor.reps || ''}
                      placeholder="比如 12"
                      onChange={(e) => patchEditor({ reps: countValue(e.target.value) })}
                    />
                  </label>
                </div>
                <p className="plan-form-hint">
                  打卡时记录完成的组数，每组 {editor.reps || 0} 个只是给自己的目标，不用一次硬撑。
                </p>
              </>
            ) : editorPreset === 'diet' ? (
              <>
                <div className="plan-field-row">
                  <label className="plan-field">
                    <span>{editorFrequency === 'daily' ? '每天吃几餐' : '每次吃几餐'}</span>
                    <input
                      className="plan-input"
                      type="text"
                      inputMode="numeric"
                      min={1}
                      max={10}
                      value={editor.dailyTarget || ''}
                      onChange={(e) => patchEditor({ dailyTarget: countValue(e.target.value) })}
                    />
                  </label>
                  <label className="plan-field">
                    <span>每餐几分饱</span>
                    <select
                      className="plan-input"
                      value={editor.fullness || '七分饱'}
                      onChange={(e) => patchEditor({ fullness: e.target.value })}
                    >
                      <option>六分饱</option>
                      <option>七分饱</option>
                      <option>八分饱</option>
                      <option>不设目标</option>
                    </select>
                  </label>
                </div>
                <p className="plan-form-hint">
                  按餐记录，不用精确算热量；先做到“停下来时不撑”。
                </p>
              </>
            ) : editorPreset === 'running' || editorPreset === 'fatloss' ? (
              <>
                <label className="plan-field">
                  <span>{editorFrequency === 'daily' ? '每天多少分钟' : '每次多少分钟'}</span>
                  <input
                    className="plan-input"
                    type="text"
                    inputMode="numeric"
                    min={1}
                    max={600}
                    value={editor.dailyTarget || ''}
                    placeholder="比如 20"
                    onChange={(e) => patchEditor({ dailyTarget: countValue(e.target.value) })}
                  />
                </label>
                <p className="plan-form-hint">
                  {editorPreset === 'running'
                    ? '跑步按分钟记，不用纠结配速；换鞋出门就算开始。'
                    : '减脂按运动分钟记，先稳定，再慢慢加量。'}
                </p>
              </>
            ) : (
              <>
                <div className="plan-field-row">
                  <label className="plan-field">
                    <span>{customDailyLabel || (editorFrequency === 'daily' ? '每天做到多少' : '每次做到多少')}</span>
                    <input
                      className="plan-input"
                      type="text"
                      inputMode="numeric"
                      min={1}
                      value={editor.dailyTarget || ''}
                      onChange={(e) => patchEditor({ dailyTarget: countValue(e.target.value) })}
                    />
                  </label>
                  <label className="plan-field">
                    <span>单位</span>
                    <input
                      className="plan-input"
                      value={editor.unit || ''}
                      placeholder="个 / 页 / 章"
                      maxLength={4}
                      onChange={(e) => patchEditor({ unit: e.target.value })}
                    />
                  </label>
                </div>
                <label className="plan-field">
                  <span>{customTotalLabel}</span>
                  <input
                    className="plan-input"
                    type="text"
                    inputMode="numeric"
                    min={1}
                    value={editor.total || ''}
                    placeholder="比如 300，填了会显示总进度"
                    onChange={(e) => patchEditor({ total: countValue(e.target.value) })}
                  />
                </label>
                <p className="plan-form-hint">
                  {editor.total
                    ? `按${editorFrequency === 'daily' ? '每天' : '每次'} ${dailyReading} ${editor.unit || '次'}，大概 ${expectedDays} ${editorFrequency === 'daily' ? '天' : '次'}完成；打卡时按${editor.unit || '次'}记。`
                    : '自定义标签也一样：自己设单位、每次做到多少；填了总目标，就会像看书一样显示百分比。'}
                </p>
              </>
            )}


            <div className="plan-more-block">
              <button
                type="button"
                className={`plan-more ${presetOpen ? 'open' : ''}`}
                onClick={() => {
                  setPresetOpen((value) => !value)
                  if (presetOpen) resetTagInput()
                }}
              >
                <Icon name="plus" size={13} />
                更多
                {(editor.tag || editorPreset !== 'other') && (
                  <span>· {editor.tag || PRESET_LABELS[editorPreset]}</span>
                )}
              </button>
              {presetOpen && (
                <>
                  <div className="plan-preset-grid">
                    {PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        className={`plan-preset ${!editor.tag && editorPreset === preset.id ? 'on' : ''}`}
                        onClick={() => applyPreset(preset.id)}
                      >
                        <b>{preset.label}</b>
                        <span>{preset.tip}</span>
                      </button>
                    ))}
                    {planTags.map((tag) => (
                      <div
                        key={tag}
                        className={`plan-preset plan-preset-custom ${editor.tag === tag ? 'on' : ''}`}
                      >
                        <button
                          type="button"
                          className="plan-preset-hit"
                          onClick={() => applyCustomTag(tag)}
                        >
                          <b>{tag}</b>
                          <span>自定义标签</span>
                        </button>
                        <button
                          type="button"
                          className="plan-preset-remove"
                          onClick={() => void removeCustomTag(tag)}
                          aria-label={`从标签列表删除${tag}`}
                          title="只删除标签，不影响已建计划"
                        >
                          <Icon name="close" size={12} />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      className={`plan-preset plan-preset-add ${tagOpen ? 'on' : ''}`}
                      onClick={() => {
                        setTagOpen((value) => !value)
                        setTagError('')
                      }}
                    >
                      <b>＋ 自定义</b>
                      <span>加一个自己的标签</span>
                    </button>
                  </div>
                  {planTags.length > 0 && (
                    <p className="plan-tag-hint">
                      点自定义标签右上角的 × 可以删除；只删标签，不影响已经建好的计划。
                    </p>
                  )}
                  {tagOpen && (
                    <div className="plan-tag-new">
                      <div className="plan-tag-form">
                        <input
                          className="plan-input plan-tag-input"
                          value={tagDraft}
                          onChange={(event) => setTagDraft(event.target.value.slice(0, 8))}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault()
                              void createTag()
                            }
                          }}
                          placeholder="比如：刷牙、练吉他、背单词"
                          maxLength={8}
                          autoFocus
                        />
                        <button type="button" className="plan-tag-save" onClick={() => void createTag()}>
                          添加
                        </button>
                      </div>
                      {tagDraft.trim() && tagSuggestion && (
                        <div className="plan-tag-sense">
                          <span className="plan-smart-icon">
                            <Icon name="sparkle" size={15} />
                          </span>
                          <div>
                            <b>识别到「{tagDraft.trim()}」</b>
                            <p>{tagSuggestion.label} · {tagSuggestion.summary}</p>
                            <span>添加后会直接套用，不合适还能改。</span>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                  {tagError && <p className="plan-tag-error">{tagError}</p>}
                </>
              )}
            </div>

            {editor.tag && tagGuide && (
              <div className="plan-tag-guide">
                <div className="plan-tag-guide-head">
                  <b>把「{editor.tag}」说清楚</b>
                  <span className="plan-tag-guide-count">
                    {tagGuideStep < 4 ? `${tagGuideStep} / 3` : '已完成'}
                  </span>
                </div>
                <div className="plan-tag-guide-dots" aria-hidden="true">
                  {[1, 2, 3].map((step) => (
                    <span
                      key={step}
                      className={`plan-tag-guide-dot ${tagGuideStep >= step + 1 || tagGuideStep === 4 ? 'done' : ''} ${tagGuideStep === step ? 'active' : ''}`}
                    />
                  ))}
                </div>
                {tagGuideStep < 4 ? (
                  <>
                    <p className="plan-tag-guide-question" aria-live="polite">
                      {tagGuideQuestion}
                    </p>
                    <input
                      className="plan-input plan-tag-guide-input"
                      value={tagGuideValue}
                      onChange={(e) => setTagGuideValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && tagGuideValue.trim()) {
                          e.preventDefault()
                          advanceTagGuide()
                        }
                      }}
                      placeholder={tagGuidePlaceholder}
                      maxLength={tagGuideStep === 3 ? 48 : 24}
                      autoFocus
                    />
                    <div className="plan-tag-guide-actions">
                      {tagGuideStep > 1 && (
                        <button
                          type="button"
                          className="plan-tag-guide-back"
                          onClick={() => setTagGuideStep(tagGuideStep - 1)}
                        >
                          上一步
                        </button>
                      )}
                      <button type="button" className="plan-tag-guide-skip" onClick={advanceTagGuide}>
                        跳过
                      </button>
                      <button
                        type="button"
                        className="plan-tag-guide-next"
                        disabled={!tagGuideValue.trim()}
                        onClick={advanceTagGuide}
                      >
                        {tagGuideStep === 3 ? '完成' : '下一步'}
                      </button>
                    </div>
                  </>
                ) : (
                  <div className={`plan-tag-guide-summary ${editor.tagSmart ? 'smart' : ''}`}>
                    {editor.tagSmart ? (
                      <>
                        <p>
                          <span>智能识别</span>
                          <b>{tagSmartSuggestion?.label || editor.tag}</b>
                        </p>
                        <p className="plan-tag-smart-copy">
                          {tagSmartSuggestion?.summary ||
                            `${editor.dailyTarget} ${editor.unit || '次'}${editor.slots?.length ? ` · ${editor.slots.join(' / ')}` : ''}`}
                        </p>
                        {tagSmartSuggestion?.hint && (
                          <p className="plan-tag-smart-copy muted">{tagSmartSuggestion.hint}</p>
                        )}
                        {editor.tag && <p className="plan-tag-guide-metric">{tagMetricMessage}</p>}
                        <button
                          type="button"
                          className="plan-tag-guide-restart"
                          onClick={() => {
                            patchEditor({ tagSmart: undefined })
                            setTagGuideStep(1)
                          }}
                        >
                          改成自己描述
                        </button>
                      </>
                    ) : (
                      <>
                        <p className={tagGuideAnswers[0] ? '' : 'blank'}>
                          <span>具体方向</span>
                          <b>{tagGuideAnswers[0] || '还没写'}</b>
                        </p>
                        <p className={tagGuideAnswers[1] ? '' : 'blank'}>
                          <span>具体做什么</span>
                          <b>{tagGuideAnswers[1] || '还没写'}</b>
                        </p>
                        <p className={tagGuideAnswers[2] ? '' : 'blank'}>
                          <span>做到什么程度</span>
                          <b>{tagGuideAnswers[2] || '还没写'}</b>
                        </p>
                        {editor.tag && (
                          <p className="plan-tag-guide-metric">{tagMetricMessage}</p>
                        )}
                        <button
                          type="button"
                          className="plan-tag-guide-restart"
                          onClick={() => setTagGuideStep(1)}
                        >
                          重新问一遍
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="plan-reminder-row">
              <div>
                <span className="plan-field-label">提醒我</span>
                <p>到点发一条本地通知，只在没完成时提醒。</p>
              </div>
              <button
                type="button"
                className={`plan-toggle ${editor.reminderEnabled ? 'on' : ''}`}
                onClick={() => patchEditor({ reminderEnabled: !editor.reminderEnabled })}
                aria-label="切换计划提醒"
              >
                <span />
              </button>
            </div>
            {editor.reminderEnabled &&
              (editorFrequency === 'daily' ? (
                <label className="plan-time-row">
                  <span>每天</span>
                  <input
                    type="time"
                    className="plan-time"
                    value={editor.reminderTime}
                    onChange={(e) => patchEditor({ reminderTime: e.target.value })}
                  />
                  <span>提醒</span>
                </label>
              ) : editorFrequency === 'weekly' ? (
                <>
                  <div className="plan-weekday-picker">
                    <span>每周哪几天提醒</span>
                    <div className="plan-reminder-days">
                      {PLAN_WEEKDAYS.map((label, day) => {
                        const on = planReminderDays(editor).includes(day)
                        return (
                          <button
                            key={label}
                            type="button"
                            className={`plan-reminder-day ${on ? 'on' : ''}`}
                            onClick={() => toggleReminderDay(day)}
                            aria-label={`每周${label}提醒`}
                          >
                            {label}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                  <label className="plan-time-row">
                    <span>提醒时间</span>
                    <input
                      type="time"
                      className="plan-time"
                      value={editor.reminderTime}
                      onChange={(e) => patchEditor({ reminderTime: e.target.value })}
                    />
                    <span>提醒</span>
                  </label>
                </>
              ) : (
                <label className="plan-time-row">
                  <span>每 {editor.intervalDays ?? 2} 天</span>
                  <input
                    type="time"
                    className="plan-time"
                    value={editor.reminderTime}
                    onChange={(e) => patchEditor({ reminderTime: e.target.value })}
                  />
                  <span>提醒</span>
                </label>
              ))}
            <p className="plan-native-note">
              网页版不能后台推送；装成 App 后，会按这个时间发系统通知。
            </p>

            <div className="plan-color-row">
              <span>给它一个颜色</span>
              <div className="plan-color-list">
                {PLAN_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    className={`plan-color ${editor.color === color ? 'on' : ''}`}
                    style={{ background: color }}
                    onClick={() => patchEditor({ color })}
                    aria-label={`颜色${color}`}
                  />
                ))}
              </div>
            </div>

            {error && <p className="form-error">{error}</p>}

            <button type="button" className="btn-primary plan-save" onClick={() => void saveEditor()}>
              保存计划
            </button>

            {plans.some((p) => p.id === editor.id) && (
              <div className="plan-delete-wrap">
                {!confirmDelete ? (
                  <button type="button" className="plan-delete" onClick={() => setConfirmDelete(true)}>
                    删除这个计划
                  </button>
                ) : (
                  <div className="plan-delete-confirm">
                    <span>删除后记录也会一起消失，确定吗？</span>
                    <button
                      type="button"
                      className="plan-delete"
                      onClick={() => {
                        void onDelete(editor.id)
                        setEditorOpen(false)
                      }}
                    >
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

      <Modal open={checkOpen} onClose={() => setCheckOpen(false)}>
        {checking && (
          <div className="plan-check-form plan-record-form">
            <p className="sheet-eyebrow">Metano · 计划记录</p>
            <h2>{checking.title}</h2>
            <p className="plan-check-sub">
              今天这件事，做到哪一步？做完多少、感觉怎么样，都可以像日记一样写下来。
            </p>
            {checking.slots?.length ? (
              <div className="plan-check-slots">
                <span>建议时段</span>
                <p>
                  {checking.slots.map((slot) => (
                    <em key={slot}>{slot}</em>
                  ))}
                </p>
              </div>
            ) : null}

            <div className="plan-status-picker" role="group" aria-label="今天完成到哪一步">
              <button
                type="button"
                className={`plan-status-option ${checkStatus === 'done' ? 'active is-done' : ''}`}
                onClick={() => {
                  setCheckStatus('done')
                  setError('')
                }}
              >
                <Icon name="check" size={16} />
                <span>做到了</span>
              </button>
              <button
                type="button"
                className={`plan-status-option ${checkStatus === 'partial' ? 'active is-partial' : ''}`}
                onClick={() => {
                  setCheckStatus('partial')
                  setError('')
                }}
              >
                <Icon name="progress" size={16} />
                <span>做了一部分</span>
              </button>
              <button
                type="button"
                className={`plan-status-option ${checkStatus === 'missed' ? 'active is-missed' : ''}`}
                onClick={() => {
                  setCheckStatus('missed')
                  setError('')
                }}
              >
                <Icon name="close" size={16} />
                <span>没做到</span>
              </button>
            </div>

            {checkNumeric && checkStatus !== 'missed' && (
              <label className="plan-field">
                <span>今天完成了多少{checkingUnit}</span>
                <input
                  className="plan-input"
                  type="text"
                  inputMode="numeric"
                  min={1}
                  value={checkValue}
                  onChange={(e) => setCheckValue(e.target.value.replace(/[^\d]/g, ''))}
                  autoFocus
                />
              </label>
            )}

            {checkStatus === 'missed' && (
              <p className="plan-record-kind-note">
                没做到也值得记下来。看见真实的一天，比假装每天都很好更有用。
              </p>
            )}

            <label className="plan-field plan-note-field">
              <span>
                今天做得怎么样？<em>可不写</em>
              </span>
              <textarea
                className="plan-note-input"
                value={checkNote}
                onChange={(e) => setCheckNote(e.target.value)}
                placeholder="比如：读了 12 页，比昨天多；或者今天太累，只做了 5 分钟。"
                maxLength={240}
                rows={3}
              />
            </label>

            <div className="plan-mood-picker">
              <span>
                今天的心情<em>可不选</em>
              </span>
              <div className="plan-mood-faces">
                {MOODS.map((mood) => (
                  <button
                    type="button"
                    key={mood.id}
                    className={`plan-mood-face ${checkMood === mood.id ? 'active' : ''}`}
                    onClick={() => setCheckMood(checkMood === mood.id ? undefined : mood.id)}
                    aria-label={`今天${mood.label}`}
                    aria-pressed={checkMood === mood.id}
                    title={mood.label}
                  >
                    <MoodFace mood={mood.id} size={27} />
                  </button>
                ))}
              </div>
            </div>

            {error && <p className="form-error">{error}</p>}
            <button type="button" className="btn-primary plan-save" onClick={() => void saveCheck()}>
              保存今天的记录
            </button>
            <p className="plan-record-footnote">这条记录会一起进入计划本、搜索和回顾。</p>
          </div>
        )}
      </Modal>

      <PlanCenter
        open={centerOpen}
        plans={plans}
        today={today}
        onClose={() => setCenterOpen(false)}
        onNew={openNew}
        onOpenDetail={openDetail}
        onEdit={openEdit}
        onRecord={(plan) => openCheck(plan, today)}
      />

      <PlanDetail
        open={detailOpen}
        plan={plans.find((plan) => plan.id === detailId) || null}
        today={today}
        onClose={() => setDetailOpen(false)}
        onEdit={openEdit}
        onRecord={openCheck}
      />
    </section>
  )
}
