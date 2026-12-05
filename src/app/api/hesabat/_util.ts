import 'server-only'
import { NextResponse } from 'next/server'
import { currentUser, errorMessage, RpcError, type User } from '@/lib/acc'

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

/** كل API في الحسابات: المستخدم من الكوكي والقاعدة، والأخطاء رسالة عربي + الفحوصات لو فيه. */
export function handler<C>(fn: (req: Request, user: User, ctx: C) => Promise<unknown>) {
  return async (req: Request, ctx: C) => {
    const user = await currentUser().catch(() => null)
    if (!user) return json({ error: 'لازم تسجل دخول' }, 401)
    try {
      return json(await fn(req, user, ctx))
    } catch (e) {
      const status = e instanceof RpcError && e.status < 500 ? 400 : 500
      if (status === 500) console.error('hesabat api', e)
      return json({ error: errorMessage(e), checks: e instanceof RpcError && Array.isArray(e.detail) ? e.detail : undefined }, status)
    }
  }
}
