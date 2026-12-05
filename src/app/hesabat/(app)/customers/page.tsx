import Link from 'next/link'
import { rpc } from '@/lib/acc'
import { N, day } from '../../ui'

export const dynamic = 'force-dynamic'

type R = { customer_id: number; name: string; branch: string; balance: number; last_day: string }

export default async function Customers({ searchParams }: { searchParams: Promise<{ branch?: string }> }) {
  const { branch } = await searchParams
  const lk = await rpc<{ branches: { code: string; name: string }[] }>('acc_lookups', {})
  const rows = await rpc<R[]>('acc_report_receivables', { p_branch: branch || null })
  const total = rows.reduce((a, r) => a + Number(r.balance), 0)
  return (
    <>
      <div className="acc-head"><h1>مديونية العملاء</h1><span className="sub">{rows.length.toLocaleString('ar-EG')} عميل عليهم رصيد</span></div>
      <form className="acc-filter">
        <label>الفرع<select name="branch" defaultValue={branch ?? ''}><option value="">كل الفروع</option>{lk.branches.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}</select></label>
        <button className="acc-btn ghost" type="submit">عرض</button>
      </form>
      <div className="acc-cards"><div className="acc-card"><div className="k">إجمالي المديونية</div><div className="v"><N v={total} /></div></div></div>
      <div className="acc-box">
        {rows.length === 0 ? <div className="empty">مفيش عملاء عليهم فلوس.</div> : (
          <div className="acc-wrap"><table className="acc-table">
            <thead><tr><th>العميل</th><th>الفرع</th><th>آخر حركة</th><th className="n">الرصيد</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.customer_id}><td><Link href={`/hesabat/customers/${r.customer_id}`}>{r.name}</Link></td><td>{r.branch ?? '—'}</td>
                <td>{day(r.last_day)}</td><td className="n"><N v={r.balance} /></td></tr>))}
            </tbody>
          </table></div>)}
      </div>
    </>
  )
}
