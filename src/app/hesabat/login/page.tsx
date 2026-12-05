export const dynamic = 'force-dynamic'

const ERR: Record<string, string> = { '1': 'الاسم أو الباسورد غلط', setup: 'النظام مش متظبط على السيرفر لسه' }

export default async function Login({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const { e } = await searchParams
  return (
    <main className="acc-login">
      <form method="post" action="/api/hesabat/login">
        <h1>الحسابات</h1>
        <p className="acc-note" style={{ margin: 0 }}>بن العمدة: الكاشات والخزينة والعملاء والعهدة</p>
        {e && <div className="acc-msg err">{ERR[e] ?? ERR['1']}</div>}
        <input name="name" placeholder="اسم المستخدم" autoComplete="username" required />
        <input name="password" type="password" placeholder="الباسورد" autoComplete="current-password" required />
        <button className="acc-btn" type="submit">دخول</button>
      </form>
    </main>
  )
}
