import { NextResponse } from 'next/server'
import { RAEES_COOKIE, RAEES_MAX_AGE, raeesConfig, raeesToken, same } from '@/lib/raees-auth'

export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const { ready, password, secret } = raeesConfig()
  const form = await req.formData().catch(() => null)
  const given = String(form?.get('password') ?? '')
  const back = (path: string) => new NextResponse(null, { status: 303, headers: { Location: path, 'Cache-Control': 'no-store' } })
  if (!ready) return back('/raees/login?e=setup')
  const [want, got] = await Promise.all([raeesToken(password, secret), raeesToken(given, secret)])
  if (!same(want, got)) {
    await new Promise((r) => setTimeout(r, 700))
    return back('/raees/login?e=1')
  }
  const res = back('/raees')
  res.cookies.set(RAEES_COOKIE, want, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: RAEES_MAX_AGE,
  })
  return res
}
