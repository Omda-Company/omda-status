import Link from 'next/link'
import { rpc } from '@/lib/acc'
import { N, Status, day, today } from '../ui'

export const dynamic = 'force-dynamic'

type Row = {
  kasha_id: string; serial: string | null; rep_id: number | null; rep: string | null; branch: string | null; status: string
  sales: number; cash: number; credit: number; collections: number; supply: number; physical: number; transfer: number; gap: number; cash_source: string
}

const SRC: Record<string, string> = { denoms: 'من الفئات', box: 'من مربع النقدي', derived: 'محسوبة (مفيش فئات)' }

export default async function Day({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const d = (await searchParams).day || today()
  const rows = await rpc<Row[]>('acc_report_day', { p_day: d })
  const sum = (k: keyof Row) => rows.reduce((a, r) => a + Number(r[k] ?? 0), 0)
  const approved = rows.filter((r) => r.status === 'approved').length
  return (
    <>
      <div className="acc-head">
        <h1>التقفيل اليومي</h1>
        <span className="sub">{day(d)}</span>
        <span className="grow" />
        <Link className="acc-btn" href="/hesabat/sheet">كاشة جديدة</Link>
      </div>
      <form className="acc-filter">
        <label>اليوم<input type="date" name="day" defaultValue={d} /></label>
        <button className="acc-btn ghost" type="submit">عرض</button>
      </form>
      <div className="acc-cards">
        <div className="acc-card"><div className="k">الكاشات</div><div className="v">{rows.length.toLocaleString('ar-EG')} <small className="muted">({approved.toLocaleString('ar-EG')} معتمدة)</small></div></div>
        <div className="acc-card"><div className="k">المبيعات</div><div className="v"><N v={sum('sales')} /></div></div>
        <div className="acc-card"><div className="k">التحصيلات</div><div className="v"><N v={sum('collections')} /></div></div>
        <div className="acc-card"><div className="k">إجمالي التوريد</div><div className="v"><N v={sum('supply')} /></div></div>
        <div className={`acc-card ${sum('gap') > 0.5 ? 'bad' : ''}`}><div className="k">عجز (+) / زيادة (−)</div><div className="v"><N v={sum('gap')} /></div></div>
      </div>
      <div className="acc-box">
        <h2>كاشة كل مندوب</h2>
        {rows.length === 0 ? <div className="empty">مفيش كاشات في اليوم ده.</div> : (
          <div className="acc-wrap"><table className="acc-table">
            <thead><tr>
              <th>المندوب</th><th>الفرع</th><th>المسلسل</th><th>الحالة</th>
              <th className="n">نقدي</th><th className="n">آجل</th><th className="n">التحصيلات</th><th className="n">التوريد</th>
              <th className="n">النقدية</th><th className="n">فودافون كاش</th><th className="n">عجز / زيادة</th><th>النقدية جاية</th>
            </tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.kasha_id}>
                <td><Link href={`/hesabat/kasha/${r.kasha_id}`}>{r.rep ?? 'مندوب مش متربط'}</Link></td>
                <td>{r.branch ?? '—'}</td><td>{r.serial ?? '—'}</td><td><Status s={r.status} /></td>
                <td className="n"><N v={r.cash} /></td><td className="n"><N v={r.credit} /></td>
                <td className="n"><N v={r.collections} /></td><td className="n"><N v={r.supply} /></td>
                <td className="n"><N v={r.physical} /></td><td className="n"><N v={r.transfer} /></td>
                <td className="n"><N v={r.gap} sign /></td><td className="muted">{SRC[r.cash_source]}</td>
              </tr>))}
            </tbody>
            <tfoot><tr>
              <td colSpan={4}>الإجمالي</td>
              <td className="n"><N v={sum('cash')} /></td><td className="n"><N v={sum('credit')} /></td>
              <td className="n"><N v={sum('collections')} /></td><td className="n"><N v={sum('supply')} /></td>
              <td className="n"><N v={sum('physical')} /></td><td className="n"><N v={sum('transfer')} /></td>
              <td className="n"><N v={sum('gap')} sign /></td><td />
            </tr></tfoot>
          </table></div>)}
      </div>
      <p className="acc-note">العجز = إجمالي التوريد − (النقدية + فودافون كاش). وأي عجز بيفضل على المندوب في حساب العهدة لحد ما يتسوّى.</p>
    </>
  )
}
