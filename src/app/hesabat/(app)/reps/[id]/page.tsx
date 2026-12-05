import Link from 'next/link'
import { notFound } from 'next/navigation'
import { rpc } from '@/lib/acc'
import { N, day, n } from '../../../ui'

export const dynamic = 'force-dynamic'

type R = {
  rep: { id: number; name: string; branch: string } | null; money_due: number; diffs: number
  van: { product_id: number; product: string; qty: number }[]
  days: { day: string; kasha_id: string; serial: string | null; supply: number; gap: number }[]
}

export default async function Rep({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id)
  if (!Number.isInteger(id)) notFound()
  const r = await rpc<R>('acc_report_rep', { p_rep: id })
  if (!r.rep) notFound()
  return (
    <>
      <div className="acc-head"><h1>عهدة: {r.rep.name}</h1><span className="sub">{r.rep.branch}</span></div>
      <div className="acc-cards">
        <div className={`acc-card ${r.money_due > 0.5 ? 'bad' : ''}`}><div className="k">فلوس عليه (عجز متراكم)</div><div className="v"><N v={r.money_due} /></div></div>
        <div className={`acc-card ${Math.abs(r.diffs) > 0.5 ? 'bad' : ''}`}><div className="k">فروق كاشة تحت التسوية</div><div className="v"><N v={r.diffs} /></div></div>
        <div className="acc-card"><div className="k">أصناف على العربية</div><div className="v">{r.van.length.toLocaleString('ar-EG')}</div></div>
      </div>
      <div className="acc-box">
        <h2>البضاعة على العربية دلوقتي</h2>
        {r.van.length === 0 ? <div className="empty">العربية فاضية في النظام.</div> : (
          <table className="acc-table"><thead><tr><th>الصنف</th><th className="n">الكمية</th></tr></thead>
            <tbody>{r.van.map((v) => <tr key={v.product_id}><td>{v.product}</td><td className="n"><span className={v.qty < 0 ? 'neg' : undefined}>{n(v.qty, 3)}</span></td></tr>)}</tbody></table>)}
      </div>
      <div className="acc-box">
        <h2>الكاشات المعتمدة</h2>
        {r.days.length === 0 ? <div className="empty">مفيش.</div> : (
          <table className="acc-table"><thead><tr><th>اليوم</th><th>المسلسل</th><th className="n">التوريد</th><th className="n">عجز / زيادة</th></tr></thead>
            <tbody>{r.days.map((d) => <tr key={d.kasha_id}><td><Link href={`/hesabat/kasha/${d.kasha_id}`}>{day(d.day)}</Link></td><td>{d.serial ?? '—'}</td>
              <td className="n"><N v={d.supply} /></td><td className="n"><N v={d.gap} sign /></td></tr>)}</tbody></table>)}
      </div>
    </>
  )
}
