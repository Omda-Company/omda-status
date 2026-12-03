/**
 * زرار «تحديث أرقام اليوم» في منصة الريس (2026-12-03، omda-ai/builds/route-dashboard.md).
 *
 * الزرار بيشغّل crack-sync في omda-data بسحبة صغيرة: job=manual، يوم واحد (اليوم بتوقيت القاهرة)، الفواتير والبنود بس.
 * اتقاست 55 ثانية من الضغطة لحد ما خلصت (2026-12-03). وبعدها /api/raees/today بيقرا أرقام اليوم من القاعدة.
 * البناء الكامل المجدول (raees-refresh) ما بيتلمسش.
 *
 * الحماية (من غير أي تخزين على السيرفر: GitHub نفسه هو السجل):
 * - تشغيلة واحدة في المرة: لو فيه أي سحبة شغالة أو مستنية (مجدولة أو من الزرار)، ما بنبدأش تانية، وبنستنى اللي شغالة.
 *   ومهم: GitHub بيلغي التشغيلة **المستنية** لو جت بعدها تانية في نفس الـ concurrency group، فلو بدأنا وسحبة الليل مستنية،
 *   كانت هتتلغي. عشان كده الشرط بيشمل queued وpending.
 * - مدة بين كل ضغطة والتانية (COOLDOWN_MIN)، وحد في اليوم (DAILY_CAP). والعدّ على كل تشغيلات workflow_dispatch،
 *   يعني لو أنس شغّل سحبة بإيده، بتتحسب.
 *
 * الملف ده من غير imports عشان التستات تشتغل بـ node مباشرة (tests/raees-refresh.test.mjs).
 */

export const COOLDOWN_MIN = 15
export const DAILY_CAP = 8
export const WORKFLOW = 'crack-sync.yml'
export const ACTIVE = ['queued', 'in_progress', 'waiting', 'requested', 'pending']
/** بعد الضغطة، GitHub بياخد ثواني لحد ما التشغيلة تظهر في القايمة. لو ما ظهرتش في المدة دي، يبقى فيه مشكلة. */
export const APPEAR_MS = 90_000

export type Run = { id: number; status: string; conclusion: string | null; event: string; created_at: string }

export type Decision =
  | { state: 'running' }
  | { state: 'cooldown'; retryAt: string }
  | { state: 'cap' }
  | { state: 'go'; day: string }

export type RefreshState = 'running' | 'done' | 'failed' | 'idle'

/** تاريخ اليوم بتوقيت القاهرة (YYYY-MM-DD). الـ runner على GitHub بتوقيت UTC، فالتاريخ بيتبعت صريح. */
export function cairoDay(at: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(at)
}

const isActive = (r: Run) => ACTIVE.includes(r.status)
const dispatched = (r: Run) => r.event === 'workflow_dispatch'

/** الضغطة دي تبدأ سحبة، ولا لأ وليه. */
export function decide(runs: Run[], now: Date): Decision {
  if (runs.some(isActive)) return { state: 'running' }
  const today = cairoDay(now)
  const mine = runs.filter((r) => dispatched(r) && cairoDay(new Date(r.created_at)) === today)
  if (mine.length >= DAILY_CAP) return { state: 'cap' }
  const last = Math.max(0, ...mine.map((r) => Date.parse(r.created_at)))
  const wait = COOLDOWN_MIN * 60_000
  if (last && now.getTime() - last < wait) return { state: 'cooldown', retryAt: new Date(last + wait).toISOString() }
  return { state: 'go', day: today }
}

/**
 * حالة التحديث للمتصفح وهو مستني.
 * since = وقت الضغطة (ms). من غيره: running لو فيه سحبة شغالة، وإلا idle.
 */
export function refreshState(runs: Run[], now: Date, since?: number): RefreshState {
  if (runs.some(isActive)) return 'running'
  if (since == null || !Number.isFinite(since)) return 'idle'
  const mine = runs
    .filter((r) => dispatched(r) && Date.parse(r.created_at) >= since - 15_000)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
  if (!mine.length) return now.getTime() - since < APPEAR_MS ? 'running' : 'failed'
  return mine[0].conclusion === 'success' ? 'done' : 'failed'
}

/** مدخلات crack-sync: نفس السحبة اللي اتقاست، والجدولة ما بتتغيرش. */
export function dispatchInputs(day: string) {
  return { job: 'manual', date_from: day, date_to: day, only: 'orders,sales_lines' }
}

export function message(d: Decision): string {
  if (d.state === 'cap') return `تم الوصول إلى حد التحديثات اليوم (${DAILY_CAP}). التحديث المجدول التالي سيكمل الأرقام.`
  if (d.state === 'cooldown') {
    const t = new Date(d.retryAt).toLocaleTimeString('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit' })
    return `تم التحديث منذ دقائق. يمكنك التحديث مرة أخرى بعد ${t}.`
  }
  if (d.state === 'running') return 'يوجد سحب من النظام يعمل الآن، وسيتم عرض أرقام اليوم بعد انتهائه.'
  return ''
}
