import Link from 'next/link'
import { rpc } from '@/lib/acc'
import { N, Status, day } from '../../ui'

export const dynamic = 'force-dynamic'

type K = { id: string; serial: string | null; day: string | null; rep: string | null; branch: string | null; status: string; invoices: number; blocks: number; warns: number }

export default async function KashaList() {
  const list = await rpc<K[]>('acc_kasha_list', {})
  return (
    <>
      <div className="acc-head">
        <h1>الكاشات</h1><span className="sub">{list.length.toLocaleString('ar-EG')} كاشة</span>
        <span className="grow" />
        <Link className="acc-btn" href="/hesabat/sheet">كاشة جديدة</Link>
      </div>
      <div className="acc-box">
        {list.length === 0 ? <div className="empty">لسه مفيش كاشات. ابدأ بـ «كاشة جديدة».</div> : (
          <div className="acc-wrap"><table className="acc-table">
            <thead><tr><th>اليوم</th><th>المسلسل</th><th>المندوب</th><th>الفرع</th><th>الحالة</th><th className="n">الفواتير</th><th>الفحوصات</th><th /></tr></thead>
            <tbody>{list.map((k) => (
              <tr key={k.id}>
                <td>{day(k.day)}</td><td>{k.serial ?? '—'}</td><td>{k.rep ?? '—'}</td><td>{k.branch ?? '—'}</td>
                <td><Status s={k.status} /></td><td className="n"><N v={k.invoices} /></td>
                <td>
                  {k.blocks > 0 && <span className="tag block">{k.blocks.toLocaleString('ar-EG')} مانع</span>}{' '}
                  {k.warns > 0 && <span className="tag warn">{k.warns.toLocaleString('ar-EG')} تنبيه</span>}
                  {k.blocks === 0 && k.warns === 0 && <span className="tag approved">سليمة</span>}
                </td>
                <td><Link href={`/hesabat/kasha/${k.id}`}>مراجعة</Link></td>
              </tr>))}
            </tbody>
          </table></div>)}
      </div>
    </>
  )
}
