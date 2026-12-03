import { NextResponse } from 'next/server'
import { WORKFLOW, decide, dispatchInputs, message, refreshState, type Run } from '@/lib/raees-refresh'

export const dynamic = 'force-dynamic'

/**
 * زرار «تحديث أرقام اليوم» (omda-ai/builds/route-dashboard.md). الـ middleware بيتأكد من دخول الريس قبل ما يوصل هنا.
 * GET  ?since=<ms>  حالة التحديث: running / done / failed / idle، وenabled (الزرار يظهر ولا لأ).
 * POST              يبدأ سحبة اليوم لو مسموح، أو يرجّع ليه لأ (running / cooldown / cap).
 * المفتاح RAEES_GH_TOKEN: fine-grained على omda-data بس، وصلاحية Actions (قراءة وكتابة). على السيرفر بس.
 */
function gh() {
  const token = (process.env.RAEES_GH_TOKEN || '').trim()
  const repo = (process.env.RAEES_GH_REPO || 'Omda-Company/omda-data').trim()
  return { token, repo, ready: token.length > 20 && /^[\w.-]+\/[\w.-]+$/.test(repo) }
}

async function call(path: string, init: RequestInit = {}) {
  const { token, repo } = gh()
  return fetch(`https://api.github.com/repos/${repo}${path}`, {
    ...init,
    cache: 'no-store',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    },
  })
}

/** تشغيلات crack-sync من امبارح لحد دلوقتي: تكفي للشغال والمستني، وكل ضغطات اليوم بتوقيت القاهرة. */
async function runs(): Promise<Run[]> {
  const from = new Date(Date.now() - 30 * 3600_000).toISOString().slice(0, 10)
  const res = await call(`/actions/workflows/${WORKFLOW}/runs?per_page=100&created=%3E%3D${from}`)
  if (!res.ok) throw new Error(`github ${res.status}`)
  const body = (await res.json()) as { workflow_runs: Run[] }
  return body.workflow_runs.map(({ id, status, conclusion, event, created_at }) => ({ id, status, conclusion, event, created_at }))
}

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

export async function GET(req: Request) {
  if (!gh().ready) return json({ enabled: false, state: 'idle' })
  const since = Number(new URL(req.url).searchParams.get('since') ?? NaN)
  try {
    return json({ enabled: true, state: refreshState(await runs(), new Date(), Number.isFinite(since) ? since : undefined) })
  } catch {
    return json({ enabled: true, state: 'failed' }, 502)
  }
}

export async function POST(req: Request) {
  // الكوكي sameSite=lax أصلًا، وده تأكيد زيادة إن الطلب من صفحة المنصة نفسها
  const origin = req.headers.get('origin')
  if (origin && origin !== new URL(req.url).origin) return json({ state: 'failed' }, 403)
  if (!gh().ready) return json({ state: 'off', message: 'زر التحديث غير مفعّل بعد.' })
  try {
    const d = decide(await runs(), new Date())
    if (d.state !== 'go') return json({ ...d, message: message(d) })
    const since = Date.now()
    const res = await call(`/actions/workflows/${WORKFLOW}/dispatches`, {
      method: 'POST',
      body: JSON.stringify({ ref: 'main', inputs: dispatchInputs(d.day) }),
    })
    if (res.status !== 204) return json({ state: 'failed' }, 502)
    return json({ state: 'started', since, day: d.day })
  } catch {
    return json({ state: 'failed' }, 502)
  }
}
