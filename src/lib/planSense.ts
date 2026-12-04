import type { PlanFrequency, PlanKind, PlanPreset } from '../types'

export type PlanSuggestion = {
  id: string
  /** 识别到的习惯类别，例如“口腔清洁”“早睡早起” */
  label: string
  /** 建议名字，用户没有自己写名字时用这个 */
  title: string
  /** 一句话建议，例如“每天 3 次 · 早上 / 饭后 / 睡前” */
  summary: string
  /** 为什么这样建议，填在智能提示卡里 */
  hint: string
  preset: PlanPreset
  kind: PlanKind
  frequency: PlanFrequency
  unit: string
  dailyTarget: number
  total?: number
  minutes?: number
  reps?: number
  sleepTime?: string
  wakeTime?: string
  /** 一天里的建议时段；只用于提示，不改变计数方式 */
  slots?: string[]
}

type Rule = Omit<PlanSuggestion, 'frequency'> & { test: RegExp }

const RULES: Rule[] = [
  {
    id: 'mouth-care',
    test: /刷牙|漱口|口腔|牙线|洗牙|牙齿/,
    label: '口腔清洁',
    title: '刷牙',
    summary: '每天 3 次 · 早上 / 饭后 / 睡前',
    hint: '早上刷牙、饭后漱口、睡前刷牙；一天记 3 次，少一次也不算断。',
    preset: 'other',
    kind: 'habit',
    unit: '次',
    dailyTarget: 3,
    slots: ['早上', '饭后', '睡前'],
  },
  {
    id: 'early-sleep',
    test: /早睡|早起|作息|睡眠|睡觉|起床/,
    label: '早睡早起',
    title: '早睡早起',
    summary: '23:00 前睡 · 07:00 前起 · 每天 1 次',
    hint: '先按 23:00 睡、07:00 起填好；真实目标时间可以在下面改。',
    preset: 'early',
    kind: 'habit',
    unit: '次',
    dailyTarget: 1,
    sleepTime: '23:00',
    wakeTime: '07:00',
  },
  {
    id: 'water',
    test: /喝水|饮水|补水|水杯|八杯水/,
    label: '补水',
    title: '喝水',
    summary: '每天 8 次 · 分时段喝',
    hint: '不用一次灌完，起床后、上午、下午、晚上分开喝更舒服。',
    preset: 'other',
    kind: 'habit',
    unit: '次',
    dailyTarget: 8,
  },
  {
    id: 'skincare',
    test: /护肤|洗脸|洁面|面膜|防晒|涂脸/,
    label: '护肤',
    title: '护肤',
    summary: '每天 2 次 · 早上 / 睡前',
    hint: '早上简单洗把脸，睡前再认真做一次；不方便时可以只记睡前。',
    preset: 'other',
    kind: 'habit',
    unit: '次',
    dailyTarget: 2,
    slots: ['早上', '睡前'],
  },
  {
    id: 'medicine',
    test: /吃药|服药|维生素|钙片|补剂|叶酸/,
    label: '按时用药',
    title: '吃药',
    summary: '每天 1 次 · 固定时间',
    hint: '先按每天 1 次填好；如果医生要求分几次，直接改上面的数字。',
    preset: 'other',
    kind: 'habit',
    unit: '次',
    dailyTarget: 1,
  },
  {
    id: 'reading',
    test: /看书|阅读|读书|读一章/,
    label: '阅读',
    title: '看书',
    summary: '每天 1 章 · 总目标 20 章',
    hint: '按章数推进，比“读几分钟”更容易看到进度；总章数可以改。',
    preset: 'book',
    kind: 'reading',
    unit: '章',
    dailyTarget: 1,
    total: 20,
  },
  {
    id: 'words',
    test: /背单词|单词|词汇|百词斩/,
    label: '背单词',
    title: '背单词',
    summary: '每天 20 个 · 总目标 300 个',
    hint: '先把每天 20 个填好，总目标 300 个大概三个月一轮。',
    preset: 'other',
    kind: 'habit',
    unit: '个',
    dailyTarget: 20,
    total: 300,
  },
  {
    id: 'study',
    test: /学习|复习|备考|刷题|做题|网课|上课/,
    label: '学习',
    title: '学习',
    summary: '每天 30 分钟',
    hint: '按分钟记比按“次”更清楚；30 分钟只是个起点，可以改。',
    preset: 'other',
    kind: 'habit',
    unit: '分钟',
    dailyTarget: 30,
  },
  {
    id: 'writing',
    test: /写作|写日记|复盘|码字|写文章/,
    label: '写作',
    title: '写日记',
    summary: '每天 15 分钟',
    hint: '先留 15 分钟，写多写少都算完成；不想计时也可以改回次数。',
    preset: 'other',
    kind: 'habit',
    unit: '分钟',
    dailyTarget: 15,
  },
  {
    id: 'workout',
    test: /健身|俯卧撑|深蹲|仰卧起坐|平板支撑|卷腹|力量训练/,
    label: '力量训练',
    title: '健身',
    summary: '每天 3 组 · 每组 12 个',
    hint: '按组和每组个数记，比只记“做了一次”更有数。',
    preset: 'fitness',
    kind: 'habit',
    unit: '组',
    dailyTarget: 3,
    reps: 12,
  },
  {
    id: 'running',
    test: /跑步|慢跑|晨跑|夜跑/,
    label: '跑步',
    title: '跑步',
    summary: '每天 20 分钟',
    hint: '先按 20 分钟填好，跑不动也可以走跑结合。',
    preset: 'running',
    kind: 'habit',
    unit: '分钟',
    dailyTarget: 20,
  },
  {
    id: 'walking',
    test: /散步|走路|快走|遛弯/,
    label: '散步',
    title: '散步',
    summary: '每天 20 分钟',
    hint: '晚饭后走一走就很好，20 分钟只是建议，可以按自己的节奏改。',
    preset: 'other',
    kind: 'habit',
    unit: '分钟',
    dailyTarget: 20,
  },
  {
    id: 'stretch',
    test: /拉伸|瑜伽|体态|肩颈/,
    label: '拉伸',
    title: '拉伸',
    summary: '每天 10 分钟',
    hint: '肩颈和腰背顺一遍就够，别追求疼。',
    preset: 'other',
    kind: 'habit',
    unit: '分钟',
    dailyTarget: 10,
  },
  {
    id: 'meditation',
    test: /冥想|打坐|呼吸练习/,
    label: '冥想',
    title: '冥想',
    summary: '每天 10 分钟',
    hint: '先坐 10 分钟，走神也没关系，回来就好。',
    preset: 'other',
    kind: 'habit',
    unit: '分钟',
    dailyTarget: 10,
  },
  {
    id: 'instrument',
    test: /练琴|吉他|钢琴|尤克里里|乐器|小提琴/,
    label: '练琴',
    title: '练琴',
    summary: '每天 30 分钟',
    hint: '按分钟记，练基本功和练曲子都算。',
    preset: 'other',
    kind: 'habit',
    unit: '分钟',
    dailyTarget: 30,
  },
  {
    id: 'drawing',
    test: /画画|绘画|插画|素描|手绘/,
    label: '画画',
    title: '画画',
    summary: '每天 1 张 · 总目标 30 张',
    hint: '一张不用画完，起了稿、练了线条也算。',
    preset: 'other',
    kind: 'habit',
    unit: '张',
    dailyTarget: 1,
    total: 30,
  },
  {
    id: 'photo',
    test: /摄影|拍照|扫街/,
    label: '摄影',
    title: '摄影',
    summary: '每天 5 张 · 总目标 100 张',
    hint: '先按 5 张练眼力，拍多拍少都可以改。',
    preset: 'other',
    kind: 'habit',
    unit: '张',
    dailyTarget: 5,
    total: 100,
  },
  {
    id: 'tidy',
    test: /整理|打扫|收纳|洗碗|清洁|收拾/,
    label: '整理',
    title: '整理',
    summary: '每天 1 次',
    hint: '每天收一小块就好，不用一次把整个房间翻一遍。',
    preset: 'other',
    kind: 'habit',
    unit: '次',
    dailyTarget: 1,
  },
  {
    id: 'cooking',
    test: /做饭|学做菜|下厨|菜谱/,
    label: '做饭',
    title: '做饭',
    summary: '每天 1 次',
    hint: '做一顿、学一道都算，先让这件事发生。',
    preset: 'other',
    kind: 'habit',
    unit: '次',
    dailyTarget: 1,
  },
  {
    id: 'language',
    test: /英语|口语|听力|外语/,
    label: '学英语',
    title: '学英语',
    summary: '每天 30 分钟',
    hint: '听说读写都算 30 分钟，不用每天换项目。',
    preset: 'other',
    kind: 'habit',
    unit: '分钟',
    dailyTarget: 30,
  },
  {
    id: 'exercise',
    test: /运动|锻炼/,
    label: '运动',
    title: '运动',
    summary: '每天 20 分钟',
    hint: '先动起来 20 分钟，具体项目可以写进名字里。',
    preset: 'other',
    kind: 'habit',
    unit: '分钟',
    dailyTarget: 20,
  },
]

function normalize(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\s，。！？、,.!?:：；;“”"'（）()【】\[\]]/g, '')
}

/**
 * 本地规则识别，不联网、不调模型。
 * 只认明确的生活/学习习惯词，认不出就返回 null，交回原来的三问流程。
 */
export function suggestPlan(raw: string): PlanSuggestion | null {
  const text = normalize(raw)
  if (!text) return null
  const rule = RULES.find((item) => item.test.test(text))
  if (!rule) return null
  const { test: _test, ...suggestion } = rule
  return { ...suggestion, frequency: 'daily' }
}
