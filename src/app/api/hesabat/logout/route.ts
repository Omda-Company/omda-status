import { NextResponse } from 'next/server'
import { ACC_COOKIE } from '@/lib/acc-auth'

export async function POST() {
  const res = new NextResponse(null, { status: 303, headers: { Location: '/hesabat/login', 'Cache-Control': 'no-store' } })
  res.cookies.set(ACC_COOKIE, '', { path: '/', maxAge: 0 })
  return res
}
