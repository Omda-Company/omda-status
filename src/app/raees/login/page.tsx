export const dynamic = 'force-dynamic'

export default async function RaeesLogin({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const { e } = await searchParams
  return (
    <main className="login">
      <form className="login-card" method="post" action="/api/raees/login">
        <div className="badge">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="شعار بن العمدة" width={62} height={62} />
        </div>
        <h1>منصة الإدارة</h1>
        <p>بُنّ العُمدة · خاص بالمهندس وائل</p>
        <label htmlFor="password" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>
          كلمة المرور
        </label>
        <input id="password" name="password" type="password" placeholder="كلمة المرور" autoComplete="current-password" required autoFocus />
        {e === '1' && <p className="err">كلمة المرور غير صحيحة.</p>}
        {e === 'setup' && <p className="err">المنصة غير مهيأة بعد.</p>}
        <button className="btn" type="submit">دخول</button>
      </form>
    </main>
  )
}
