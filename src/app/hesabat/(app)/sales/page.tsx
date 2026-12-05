import { rpc } from '@/lib/acc'
import { N, day, monthStart, n, today } from '../../ui'

export const dynamic = 'force-dynamic'

type S = {
  total: { qty: number; value: number }
  by_rep: { rep_id: number; rep: string; branch: string; qty: number; value: number }[]
  by_product: { product_id: number; product: string; qty: number; value: number }[]
  by_day: { day: string; qty: number; value: number }[]
}

export default async function Sales({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const sp = await searchParams
  const from = sp.from || monthStart(), to = sp.to || today()
  const s = await rpc<S>('acc_report_sales', { p_from: from, p_to: to })
  const T = ({ title, rows, label }: { title: string; rows: { k: string; label: string; qty: number; value: number }[]; label: string }) => (
    <div className="acc-box"><h2>{title}</h2>
      {rows.length === 0 ? <div className="empty">مفيش مبيعات معتمدة في الفترة.</div> : (
        <table className="acc-table"><thead><tr><th>{label}</th><th className="n">الكمية</th><th className="n">القيمة</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.k}><td>{r.label}</td><td className="n">{n(r.qty, 3)}</td><td className="n"><N v={r.value} /></td></tr>)}</tbody></table>)}
    </div>)
  return (
    <>
      <div className="acc-head"><h1>المبيعات</h1><span className="sub">من الكاشات المعتمدة · {day(from)} ← {day(to)}</span></div>
      <form className="acc-filter">
        <label>من<input type="date" name="from" defaultValue={from} /></label>
        <label>إلى<input type="date" name="to" defaultValue={to} /></label>
        <button className="acc-btn ghost" type="submit">عرض</button>
      </form>
      <div className="acc-cards"><div className="acc-card"><div className="k">إجمالي البضاعة المباعة (قبل الخصم)</div><div className="v"><N v={s.total.value} /></div></div></div>
      <T title="بالمندوب" label="المندوب" rows={s.by_rep.map((r) => ({ k: String(r.rep_id), label: `${r.rep} (${r.branch ?? '—'})`, qty: r.qty, value: r.value }))} />
      <T title="بالصنف" label="الصنف" rows={s.by_product.map((r) => ({ k: String(r.product_id), label: r.product, qty: r.qty, value: r.value }))} />
      <T title="باليوم" label="اليوم" rows={s.by_day.map((r) => ({ k: r.day, label: day(r.day), qty: r.qty, value: r.value }))} />
    </>
  )
}
