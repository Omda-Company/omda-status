import { NextResponse } from 'next/server'
import { rpc, type User } from '@/lib/acc'
import { ACC_COOKIE, ACC_MAX_AGE, accToken } from '@/lib/acc-auth'

export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const form = await req.formData().catch(() => null)
  const name = String(form?.get('name') ?? '').trim()
  const password = String(form?.get('password') ?? '')
  const back = (path: string) => new NextResponse(null, { status: 303, headers: { Location: path, 'Cache-Control': 'no-store' } })
  let user: User | null = null
  try {
    if (name && password) user = await rpc<User | null>('acc_login', { p_name: name, p_pass: password })
  } catch (e) {
    console.error('hesabat login', e)
    return back('/hesabat/login?e=setup')
  }
  if (!user) {
    await new Promise((r) => setTimeout(r, 700))
    return back('/hesabat/login?e=1')
  }
  const res = back('/hesabat')
  res.cookies.set(ACC_COOKIE, await accToken(user.id), {
    httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: ACC_MAX_AGE,
  })
  return res
}
