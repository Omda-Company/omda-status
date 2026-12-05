import Link from 'next/link'
import { requireUser } from '@/lib/acc'

export const dynamic = 'force-dynamic'

const NAV = [
  ['/hesabat', 'التقفيل اليومي'],
  ['/hesabat/kasha', 'الكاشات'],
  ['/hesabat/treasury', 'الخزينة'],
  ['/hesabat/customers', 'العملاء'],
  ['/hesabat/reps', 'المناديب والعهدة'],
  ['/hesabat/sales', 'المبيعات'],
  ['/hesabat/trial-balance', 'ميزان المراجعة'],
] as const

const ROLE = { entry: 'إدخال', reviewer: 'مراجع', admin: 'مدير' }

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser()
  return (
    <div className="acc">
      <nav className="acc-side" aria-label="الحسابات">
        <div className="acc-brand">الحسابات<small>بن العمدة</small></div>
        {NAV.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
        <div className="acc-user">
          {user.name} <span className="muted">({ROLE[user.role]})</span>
          <form method="post" action="/api/hesabat/logout"><button type="submit">خروج</button></form>
        </div>
      </nav>
      <main className="acc-main">{children}</main>
    </div>
  )
}
