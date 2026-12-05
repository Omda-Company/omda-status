import Link from 'next/link'
import { rpc } from '@/lib/acc'

export const dynamic = 'force-dynamic'

export default async function Reps() {
  const lk = await rpc<{ reps: { id: number; name: string; branch: string }[]; branches: { code: string; name: string }[] }>('acc_lookups', {})
  const byBranch = lk.branches.map((b) => ({ ...b, reps: lk.reps.filter((r) => r.branch === b.code) }))
  return (
    <>
      <div className="acc-head"><h1>المناديب والعهدة</h1></div>
      {byBranch.map((b) => (
        <div className="acc-box" key={b.code}>
          <h2>{b.name}</h2>
          {b.reps.length === 0 ? <div className="empty">مفيش مناديب.</div> : (
            <div className="pad" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {b.reps.map((r) => <Link key={r.id} className="acc-btn ghost" href={`/hesabat/reps/${r.id}`}>{r.name}</Link>)}
            </div>)}
        </div>))}
    </>
  )
}
