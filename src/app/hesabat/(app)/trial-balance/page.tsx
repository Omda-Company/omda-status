import { rpc } from '@/lib/acc'
import { ACCOUNTS, day, n, today } from '../../ui'

export const dynamic = 'force-dynamic'

type TB = { accounts: { account: string; name: string; kind: string; debit: number; credit: number; balance: number }[]; total_debit: number; total_credit: number; total: number }

export default async function TrialBalance({ searchParams }: { searchParams: Promise<{ to?: string }> }) {
  const to = (await searchParams).to || today()
  const tb = await rpc<TB>('acc_report_trial_balance', { p_to: to })
  const ok = Math.abs(Number(tb.total)) < 0.005
  return (
    <>
      <div className="acc-head"><h1>ميزان المراجعة</h1><span className="sub">لحد {day(to)}</span>
        <span className={`tag ${ok ? 'approved' : 'block'}`}>{ok ? 'متوازن' : 'مش متوازن'}</span></div>
      <form className="acc-filter"><label>لحد<input type="date" name="to" defaultValue={to} /></label><button className="acc-btn ghost" type="submit">عرض</button></form>
      <div className="acc-box">
        <table className="acc-table">
          <thead><tr><th>الكود</th><th>الحساب</th><th className="n">مدين</th><th className="n">دائن</th><th className="n">الرصيد</th></tr></thead>
          <tbody>{tb.accounts.map((a) => (
            <tr key={a.account}><td>{a.account}</td><td>{ACCOUNTS[a.account] ?? a.name}</td><td className="n">{n(a.debit)}</td><td className="n">{n(a.credit)}</td>
              <td className="n"><b>{n(a.balance)}</b> <span className="muted">{a.balance > 0 ? 'مدين' : a.balance < 0 ? 'دائن' : ''}</span></td></tr>))}
          </tbody>
          <tfoot><tr><td colSpan={2}>الإجمالي</td><td className="n">{n(tb.total_debit)}</td><td className="n">{n(tb.total_credit)}</td><td className="n">{n(tb.total)}</td></tr></tfoot>
        </table>
      </div>
      <p className="acc-note">كل كاشة معتمدة = قيد مدينه = دائنه. فمجموع الأرصدة لازم يبقى صفر دايمًا، ولو مش صفر يبقى فيه مشكلة في النظام نفسه.</p>
    </>
  )
}
