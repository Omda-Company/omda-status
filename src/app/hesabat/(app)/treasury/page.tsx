import Link from 'next/link'
import { rpc } from '@/lib/acc'
import { ACCOUNTS, N, day, monthStart, n, today } from '../../ui'

export const dynamic = 'force-dynamic'

type Move = { day: string; debit: number; credit: number; memo: string; kasha_id: string | null; kind: string; balance: number }
type T = { accounts: { account: string; opening: number; closing: number; moves: Move[] }[] }

export default async function Treasury({ searchParams }: { searchParams: Promise<{ branch?: string; from?: string; to?: string }> }) {
  const sp = await searchParams
  const lk = await rpc<{ branches: { code: string; name: string }[] }>('acc_lookups', {})
  const branch = sp.branch || lk.branches[0]?.code
  const from = sp.from || monthStart(), to = sp.to || today()
  const t = branch ? await rpc<T>('acc_report_treasury', { p_branch: branch, p_from: from, p_to: to }) : { accounts: [] }
  return (
    <>
      <div className="acc-head"><h1>الخزينة وفودافون كاش</h1><span className="sub">{day(from)} ← {day(to)}</span></div>
      <form className="acc-filter">
        <label>الفرع<select name="branch" defaultValue={branch}>{lk.branches.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}</select></label>
        <label>من<input type="date" name="from" defaultValue={from} /></label>
        <label>إلى<input type="date" name="to" defaultValue={to} /></label>
        <button className="acc-btn ghost" type="submit">عرض</button>
      </form>
      {!branch && <div className="empty">مفيش فروع متسجلة.</div>}
      {t.accounts.map((a) => (
        <div className="acc-box" key={a.account}>
          <h2>{ACCOUNTS[a.account]}: رصيد أول <N v={a.opening} /> ← آخر <N v={a.closing} /></h2>
          {a.moves.length === 0 ? <div className="empty">مفيش حركة في الفترة.</div> : (
            <div className="acc-wrap"><table className="acc-table">
              <thead><tr><th>اليوم</th><th>البيان</th><th className="n">داخل</th><th className="n">خارج</th><th className="n">الرصيد</th><th /></tr></thead>
              <tbody>{a.moves.map((m, i) => (
                <tr key={i}><td>{day(m.day)}</td><td>{m.memo}{m.kind === 'reverse' && <span className="tag warn"> عكسي</span>}</td>
                  <td className="n">{m.debit ? n(m.debit) : ''}</td><td className="n">{m.credit ? n(m.credit) : ''}</td><td className="n"><b>{n(m.balance)}</b></td>
                  <td>{m.kasha_id && <Link href={`/hesabat/kasha/${m.kasha_id}`}>الكاشة</Link>}</td></tr>))}
              </tbody>
            </table></div>)}
        </div>))}
      <p className="acc-note">النقدية بتدخل الخزينة لما الكاشة تتعتمد (التوريد). والصرف والتوريد للخزينة الرئيسية لسه ما دخلوش النظام.</p>
    </>
  )
}
