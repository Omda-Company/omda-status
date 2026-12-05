import Link from 'next/link'
import { notFound } from 'next/navigation'
import { can, requireUser, rpc } from '@/lib/acc'
import { ACCOUNTS, N, Status, day, n } from '../../../ui'
import { Actions, Linker, type Unlinked } from './actions'

export const dynamic = 'force-dynamic'

type Check = { code: string; level: 'block' | 'warn'; message: string; line?: number; expected?: number; actual?: unknown }
type Totals = Record<'cash' | 'credit' | 'invoices' | 'collections' | 'supply' | 'transfer' | 'physical' | 'gap' | 'goods' | 'discount' | 'net' | 'front_back_diff', number> & { cash_source: string }
type Get = {
  kasha: { id: string; serial: string | null; rep_id: number | null; rep_name: string | null; branch_code: string | null; day: string | null; status: string; approved_at: string | null; override_reason: string | null }
  customers: { line: number; name: string | null; customer_id: number | null; customer: string | null; cash: number | null; credit: number | null; collection: number | null }[]
  items: { line_no: number; product_id: number | null; product_name: string | null; product: string | null; open: number | null; load: number | null; ret: number | null; count: number | null; sales_eff: number; price_eff: number | null; value_eff: number | null }[]
  totals: Totals
  checks: Check[]
  journal: { account: string; name: string; party_type: string; party_id: string; party: string | null; debit: number; credit: number; memo: string }[] | null
}
type Lookups = { reps: { id: number; name: string; branch: string }[]; products: { id: number; name: string; price: number | null }[]; customers: { id: number; name: string; branch: string }[]; branches: { code: string; name: string }[] }

const SECTION: Record<string, string> = { serial_dup: 'الورقة', no_rep: 'الورقة', no_day: 'الورقة', line_total: 'الوش', credit_no_customer: 'الوش', front_back: 'الوش والضهر', supply_gap: 'التوريد', item_sales: 'الضهر', item_value: 'الضهر', item_unknown: 'الضهر', item_negative: 'الضهر', item_no_price: 'الضهر', count_missing: 'الضهر', open_continuity: 'الضهر' }

/** معاينة القيد قبل الاعتماد: نفس قواعد acc.kasha_approve (docs/accounting.md). بعد الاعتماد بيظهر القيد الحقيقي من القاعدة. */
function preview(g: Get) {
  const t = g.totals
  const L: { account: string; party: string; debit: number; credit: number; memo: string }[] = []
  const add = (account: string, party: string, amount: number, side: 'D' | 'C', memo: string) => {
    const a = Math.round(amount * 100) / 100
    if (a) L.push({ account, party, debit: side === 'D' ? a : 0, credit: side === 'C' ? a : 0, memo })
  }
  const rep = g.kasha.rep_name ?? 'المندوب', br = g.kasha.branch_code ?? 'الفرع'
  add('4100', br, t.goods, 'C', 'المبيعات')
  add('4190', br, t.discount, 'D', 'الخصم')
  add('1300', rep, t.cash, 'D', 'بيع نقدي')
  for (const c of g.customers) {
    const who = c.customer ?? c.name ?? '؟'
    add('1200', who, c.credit ?? 0, 'D', 'بيع آجل')
    add('1300', rep, c.collection ?? 0, 'D', 'تحصيل')
    add('1200', who, c.collection ?? 0, 'C', 'تحصيل')
  }
  if (t.front_back_diff > 0) add('1490', rep, t.front_back_diff, 'D', 'فرق الوش والضهر')
  if (t.front_back_diff < 0) add('1490', rep, -t.front_back_diff, 'C', 'فرق الوش والضهر')
  add('1100', br, t.physical, 'D', 'توريد نقدية')
  add('1300', rep, t.physical, 'C', 'توريد نقدية')
  add('1110', br, t.transfer, 'D', 'توريد فودافون كاش')
  add('1300', rep, t.transfer, 'C', 'توريد فودافون كاش')
  return L
}

export default async function Review({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const [user, g] = await Promise.all([requireUser(), rpc<Get | null>('acc_kasha_get', { p_id: id })])
  if (!g) notFound()
  const lk = await rpc<Lookups>('acc_lookups', { p_branch: g.kasha.branch_code })
  const k = g.kasha, t = g.totals
  const approved = k.status === 'approved'
  const blocks = g.checks.filter((c) => c.level === 'block')
  const warns = g.checks.filter((c) => c.level === 'warn')

  const unlinked: Unlinked[] = []
  if (!k.rep_id) unlinked.push({ kind: 'rep', alias: k.rep_name ?? '', required: true, where: 'اسم المندوب' })
  for (const c of g.customers) if (!c.customer_id && c.name)
    unlinked.push({ kind: 'customer', alias: c.name, required: (c.credit ?? 0) !== 0 || (c.collection ?? 0) !== 0, where: `الوش، سطر ${n(c.line)}` })
  for (const i of g.items) if (!i.product_id && i.product_name)
    unlinked.push({ kind: 'product', alias: i.product_name, required: [i.open, i.load, i.ret, i.count].some((v) => (v ?? 0) !== 0), where: `الضهر، سطر ${n(i.line_no)}` })

  const lines = approved && g.journal ? g.journal.map((j) => ({ account: j.account, party: j.party ?? j.party_id, debit: j.debit, credit: j.credit, memo: j.memo })) : preview(g)
  const dr = lines.reduce((a, l) => a + Number(l.debit), 0), cr = lines.reduce((a, l) => a + Number(l.credit), 0)

  return (
    <>
      <div className="acc-head">
        <h1>كاشة {k.serial ?? 'من غير مسلسل'}</h1>
        <Status s={k.status} />
        <span className="sub">{k.rep_name ?? 'مندوب؟'} · {k.branch_code ?? 'فرع؟'} · {day(k.day)}</span>
        <span className="grow" />
        <Link className="acc-btn ghost" href={`/hesabat/sheet?id=${k.id}`}>{approved ? 'عرض الورقة' : 'فتح الورقة وتعديلها'}</Link>
      </div>

      <div className="acc-cards">
        <div className="acc-card"><div className="k">إجمالي الفواتير (الوش)</div><div className="v"><N v={t.invoices} /></div></div>
        <div className="acc-card"><div className="k">صافي البضاعة (الضهر)</div><div className="v"><N v={t.net} /></div></div>
        <div className="acc-card"><div className="k">التحصيلات</div><div className="v"><N v={t.collections} /></div></div>
        <div className="acc-card"><div className="k">إجمالي التوريد</div><div className="v"><N v={t.supply} /></div></div>
        <div className="acc-card"><div className="k">النقدية + فودافون كاش</div><div className="v"><N v={t.physical + t.transfer} /></div></div>
        <div className={`acc-card ${t.gap > 0.5 ? 'bad' : t.gap < -0.5 ? 'good' : ''}`}><div className="k">{t.gap >= 0 ? 'عجز على المندوب' : 'زيادة'}</div><div className="v"><N v={Math.abs(t.gap)} /></div></div>
      </div>

      <div className="acc-box">
        <h2>الفحوصات</h2>
        {g.checks.length === 0 ? <div className="empty">كل الفحوصات سليمة.</div> : (
          <ul className="checks">
            {[...blocks, ...warns].map((c, i) => (
              <li key={i}>
                <span className={`tag ${c.level}`}>{c.level === 'block' ? 'مانع' : 'تنبيه'}</span>
                <span className="muted">{SECTION[c.code] ?? ''}{c.line ? `، سطر ${n(c.line)}` : ''}</span>
                <span>{c.message}</span>
                {c.expected !== undefined && <span className="muted">المفروض <b><N v={c.expected} /></b> والمكتوب <b>{typeof c.actual === 'number' ? n(c.actual) : String(c.actual ?? '—')}</b></span>}
                {c.expected === undefined && c.actual != null && <span className="muted">«{String(c.actual)}»</span>}
              </li>))}
          </ul>)}
      </div>

      {!approved && unlinked.length > 0 && (
        <div className="acc-box">
          <h2>أسماء محتاجة ربط ({n(unlinked.length)})</h2>
          <div className="pad acc-note">الاسم المكتوب بخط الإيد بيتربط مرة واحدة، وبعد كده بيتعرف لوحده في كل الكاشات الجاية.</div>
          <Linker items={unlinked} lookups={lk} branch={k.branch_code} canLink={can.approve(user)} />
        </div>
      )}

      <div className="acc-box">
        <h2>{approved ? 'القيد اللي اتعمل' : 'القيد اللي هيتعمل عند الاعتماد (معاينة)'}</h2>
        <div className="acc-wrap"><table className="acc-table">
          <thead><tr><th>الحساب</th><th>الطرف</th><th>البيان</th><th className="n">مدين</th><th className="n">دائن</th></tr></thead>
          <tbody>{lines.map((l, i) => (
            <tr key={i}><td>{l.account} {ACCOUNTS[l.account]}</td><td>{l.party}</td><td>{l.memo}</td>
              <td className="n">{Number(l.debit) ? n(l.debit) : ''}</td><td className="n">{Number(l.credit) ? n(l.credit) : ''}</td></tr>))}
          </tbody>
          <tfoot><tr><td colSpan={3}>الإجمالي {Math.abs(dr - cr) < 0.005 ? '(متوازن)' : '(مش متوازن: فيه فرق الوش والضهر)'}</td><td className="n">{n(dr)}</td><td className="n">{n(cr)}</td></tr></tfoot>
        </table></div>
      </div>

      <div className="acc-box">
        <h2>حركة البضاعة على العربية</h2>
        <div className="acc-wrap"><table className="acc-table">
          <thead><tr><th>الصنف</th><th className="n">رصيد أول</th><th className="n">تحميل</th><th className="n">مرتجع</th><th className="n">جرد</th><th className="n">المبيعات</th><th className="n">السعر</th><th className="n">القيمة</th></tr></thead>
          <tbody>{g.items.map((i) => (
            <tr key={i.line_no}><td>{i.product ?? <span className="neg">{i.product_name} (مش متربط)</span>}</td>
              <td className="n">{n(i.open, 3)}</td><td className="n">{n(i.load, 3)}</td><td className="n">{n(i.ret, 3)}</td><td className="n">{i.count == null ? '—' : n(i.count, 3)}</td>
              <td className="n"><b>{n(i.sales_eff, 3)}</b></td><td className="n">{i.price_eff == null ? '—' : n(i.price_eff)}</td><td className="n">{i.value_eff == null ? '—' : n(i.value_eff)}</td></tr>))}
          </tbody>
          <tfoot><tr><td colSpan={7}>إجمالي البضاعة {t.discount ? `− خصم ${n(t.discount)}` : ''}</td><td className="n">{n(t.goods)}</td></tr></tfoot>
        </table></div>
      </div>

      <Actions id={k.id} approved={approved} blocks={blocks.map((b) => b.code)} frontBack={t.front_back_diff}
        canApprove={can.approve(user)} canUnapprove={can.unapprove(user)} override={k.override_reason} />
    </>
  )
}
