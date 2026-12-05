import Link from 'next/link'
import { notFound } from 'next/navigation'
import { rpc } from '@/lib/acc'
import { N, day, n } from '../../../ui'

export const dynamic = 'force-dynamic'

type S = { customer: { id: number; name: string; branch: string } | null; balance: number; moves: { day: string; debit: number; credit: number; memo: string; kasha_id: string | null; kind: string; balance: number }[] }

export default async function Statement({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id)
  if (!Number.isInteger(id)) notFound()
  const s = await rpc<S>('acc_report_customer', { p_customer: id })
  if (!s.customer) notFound()
  return (
    <>
      <div className="acc-head"><h1>كشف حساب: {s.customer.name}</h1><span className="sub">{s.customer.branch}</span></div>
      <div className="acc-cards"><div className={`acc-card ${s.balance > 0 ? 'bad' : ''}`}><div className="k">الرصيد عليه</div><div className="v"><N v={s.balance} /></div></div></div>
      <div className="acc-box">
        {s.moves.length === 0 ? <div className="empty">مفيش حركة.</div> : (
          <div className="acc-wrap"><table className="acc-table">
            <thead><tr><th>اليوم</th><th>البيان</th><th className="n">مدين (عليه)</th><th className="n">دائن (دفع)</th><th className="n">الرصيد</th><th /></tr></thead>
            <tbody>{s.moves.map((m, i) => (
              <tr key={i}><td>{day(m.day)}</td><td>{m.memo}{m.kind === 'reverse' && <span className="tag warn"> عكسي</span>}</td>
                <td className="n">{m.debit ? n(m.debit) : ''}</td><td className="n">{m.credit ? n(m.credit) : ''}</td><td className="n"><b>{n(m.balance)}</b></td>
                <td>{m.kasha_id && <Link href={`/hesabat/kasha/${m.kasha_id}`}>الكاشة</Link>}</td></tr>))}
            </tbody>
          </table></div>)}
      </div>
    </>
  )
}
