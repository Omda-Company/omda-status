import { NextResponse, type NextRequest } from 'next/server'
import { COOKIE, config as authConfig, same, tokenFor } from '@/lib/auth'
import { RAEES_COOKIE, isRaees } from '@/lib/raees-auth'
import { ACC_COOKIE, accUserId } from '@/lib/acc-auth'

/** كل صفحة مقفولة ما عدا صفحة الدخول ومسارها، واللوجو، والنماذج العامة بالرمز (/f و/api/form). */
export async function middleware(req: NextRequest) {
  // منصة الريس (/raees): دخول منفصل بباسورد خاص بيه، ومالهاش علاقة بباسورد اللوحة
  const p = req.nextUrl.pathname
  if (p === '/raees' || p.startsWith('/raees/') || p.startsWith('/api/raees/')) {
    if (p === '/raees/login' || p === '/api/raees/login') return NextResponse.next()
    if (await isRaees(req.cookies.get(RAEES_COOKIE)?.value)) return NextResponse.next()
    if (p.startsWith('/api/')) return new NextResponse('unauthorized', { status: 401, headers: { 'Cache-Control': 'no-store' } })
    const to = req.nextUrl.clone()
    to.pathname = '/raees/login'
    to.search = ''
    return NextResponse.redirect(to)
  }

  // نظام الحسابات (/hesabat): دخول بالمستخدم من القاعدة، ومالوش علاقة بباسورد اللوحة ولا المنصة
  if (p === '/hesabat' || p.startsWith('/hesabat/') || p.startsWith('/api/hesabat/')) {
    if (p === '/hesabat/login' || p === '/api/hesabat/login') return NextResponse.next()
    if (await accUserId(req.cookies.get(ACC_COOKIE)?.value)) return NextResponse.next()
    if (p.startsWith('/api/')) return new NextResponse('unauthorized', { status: 401, headers: { 'Cache-Control': 'no-store' } })
    const to = req.nextUrl.clone()
    to.pathname = '/hesabat/login'
    to.search = ''
    return NextResponse.redirect(to)
  }

  const { ready, password, secret } = authConfig()
  if (!ready) {
    return new NextResponse('اللوحة غير مهيأة بعد.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    })
  }

  const cookie = req.cookies.get(COOKIE)?.value ?? ''
  if (cookie && same(cookie, await tokenFor(password, secret))) return NextResponse.next()

  // الـ middleware لازم يحوّل لعنوان كامل (Next بيرفض العنوان النسبي هنا). nextUrl بياخد الدومين من الطلب نفسه.
  const url = req.nextUrl.clone()
  url.pathname = '/login'
  url.search = ''
  return NextResponse.redirect(url)
}

export const config = {
  // _vercel: سكريبت Vercel Analytics وإرسال الزيارات، لازم يعدّي من غير دخول
  matcher: ['/((?!login|api/login|api/form|f/|_vercel|_next/static|_next/image|logo.png|favicon.ico|robots.txt).*)'],
}
