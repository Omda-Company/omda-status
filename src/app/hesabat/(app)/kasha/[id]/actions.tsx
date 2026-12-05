'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

export type Unlinked = { kind: 'rep' | 'customer' | 'product'; alias: string; required: boolean; where: string }
type Lookups = { reps: { id: number; name: string }[]; products: { id: number; name: string }[]; customers: { id: number; name: string }[]; branches: { code: string; name: string }[] }

const KIND = { rep: 'مندوب', customer: 'عميل', product: 'صنف' }

async function post(url: string, body: unknown) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw Object.assign(new Error(j.error || 'تعذر التنفيذ'), { checks: j.checks })
  return j
}

function Row({ u, lookups, branch, canLink, onDone }: { u: Unlinked; lookups: Lookups; branch: string | null; canLink: boolean; onDone: (m: string) => void }) {
  const [target, setTarget] = useState('')
  const [text, setText] = useState('')
  const [newBranch, setNewBranch] = useState(branch ?? '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  // العملاء كتير (آلاف): بحث بالاسم من قايمة مشتركة، والقيمة «الاسم #الرقم»
  const isCust = u.kind === 'customer'
  const chosen = isCust ? (text.match(/#(\d+)$/)?.[1] ?? '') : target
  const options = u.kind === 'rep' ? lookups.reps : lookups.products
  const run = async (fn: () => Promise<unknown>, msg: string) => {
    setBusy(true); setErr('')
    try { await fn(); onDone(msg) } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <tr>
      <td>{KIND[u.kind]}</td>
      <td><b>{u.alias || '—'}</b>{u.required && <span className="tag block" style={{ marginInlineStart: 6 }}>لازم</span>}</td>
      <td className="muted">{u.where}</td>
      <td>
        {isCust
          ? <input className="acc-field" list="acc-customers" value={text} onChange={(e) => setText(e.target.value)} placeholder="ابحث باسم العميل…" disabled={!canLink || busy} aria-label={`ربط ${u.alias}`} style={{ minWidth: 220 }} />
          : <select className="acc-field" value={target} onChange={(e) => setTarget(e.target.value)} disabled={!canLink || busy} aria-label={`ربط ${u.alias}`}>
              <option value="">اختار {KIND[u.kind]}…</option>
              {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>}{' '}
        <button className="acc-btn ghost" disabled={!canLink || busy || !chosen}
          onClick={() => run(() => post('/api/hesabat/alias', { kind: u.kind, alias: u.alias, target: chosen }), `«${u.alias}» اتربط`)}>ربط</button>
        {' '}
        {u.kind === 'rep' && (
          <select className="acc-field" value={newBranch} onChange={(e) => setNewBranch(e.target.value)} disabled={!canLink || busy} aria-label="فرع المندوب الجديد">
            <option value="">فرع المندوب الجديد…</option>
            {lookups.branches.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
          </select>
        )}{' '}
        <button className="acc-btn ghost" disabled={!canLink || busy || !u.alias || (u.kind === 'rep' && !newBranch)}
          onClick={() => run(() => post('/api/hesabat/master', { kind: u.kind, name: u.alias, alias: u.alias, branch: u.kind === 'rep' ? newBranch : branch }), `«${u.alias}» اتضاف ${KIND[u.kind]} جديد`)}>
          إضافة كـ{KIND[u.kind]} جديد</button>
        {err && <div className="neg" style={{ fontSize: 13 }}>{err}</div>}
      </td>
    </tr>
  )
}

export function Linker({ items, lookups, branch, canLink }: { items: Unlinked[]; lookups: Lookups; branch: string | null; canLink: boolean }) {
  const router = useRouter()
  const [msg, setMsg] = useState('')
  const done = (m: string) => { setMsg(m); router.refresh() }
  return (
    <>
      {msg && <div className="acc-msg ok" style={{ margin: '0 14px 10px' }}>{msg}</div>}
      {!canLink && <div className="acc-msg err" style={{ margin: '0 14px 10px' }}>الربط للمراجع أو المدير بس.</div>}
      <datalist id="acc-customers">{lookups.customers.map((c) => <option key={c.id} value={`${c.name} #${c.id}`} />)}</datalist>
      <div className="acc-wrap"><table className="acc-table">
        <thead><tr><th>النوع</th><th>المكتوب</th><th>فين</th><th>يتربط بـ</th></tr></thead>
        <tbody>{items.map((u, i) => <Row key={u.kind + u.alias + i} u={u} lookups={lookups} branch={branch} canLink={canLink} onDone={done} />)}</tbody>
      </table></div>
    </>
  )
}

export function Actions({ id, approved, blocks, frontBack, canApprove, canUnapprove, override }: {
  id: string; approved: boolean; blocks: string[]; frontBack: number; canApprove: boolean; canUnapprove: boolean; override: string | null
}) {
  const router = useRouter()
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const hard = blocks.filter((b) => b !== 'front_back')
  const needsOverride = blocks.includes('front_back')
  const run = async (url: string, body: unknown, ok: string) => {
    setBusy(true); setMsg(null)
    try { await post(url, body); setMsg({ ok: true, text: ok }); setReason(''); router.refresh() }
    catch (e) { setMsg({ ok: false, text: (e as Error).message }) } finally { setBusy(false) }
  }

  if (approved) return (
    <div className="acc-box">
      <h2>الكاشة معتمدة</h2>
      <div className="pad">
        {override && <p className="acc-note">اتعتمدت بفرق بين الوش والضهر، والسبب: {override}</p>}
        {msg && <div className={`acc-msg ${msg.ok ? 'ok' : 'err'}`}>{msg.text}</div>}
        {canUnapprove ? (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <input className="acc-field" style={{ flex: 1, minWidth: 220 }} placeholder="سبب إلغاء الاعتماد (إجباري)" value={reason} onChange={(e) => setReason(e.target.value)} />
            <button className="acc-btn danger" disabled={busy || !reason.trim()}
              onClick={() => run(`/api/hesabat/kasha/${id}/unapprove`, { reason }, 'اتلغى الاعتماد: اتعمل قيد عكسي والكاشة رجعت مسودة')}>إلغاء الاعتماد</button>
          </div>
        ) : <p className="acc-note">التعديل بعد الاعتماد بيحتاج المدير يلغي الاعتماد الأول (بقيد عكسي، من غير مسح).</p>}
      </div>
    </div>
  )

  return (
    <div className="acc-box">
      <h2>الاعتماد</h2>
      <div className="pad">
        {msg && <div className={`acc-msg ${msg.ok ? 'ok' : 'err'}`}>{msg.text}</div>}
        {hard.length > 0 && <p className="neg">فيه {hard.length.toLocaleString('ar-EG')} فحص مانع لازم يتحل الأول (فوق في الفحوصات).</p>}
        {needsOverride && (
          <p className="acc-note">إجمالي الفواتير مش = صافي البضاعة (الفرق {Math.abs(frontBack).toLocaleString('ar-EG')}). ينفع تعتمد بسبب مكتوب، والفرق بيروح حساب «فروق كاشة» على المندوب لحد ما يتسوّى.</p>
        )}
        {!canApprove && <p className="acc-note">الاعتماد للمراجع أو المدير بس. الكاشة محفوظة مسودة.</p>}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {needsOverride && <input className="acc-field" style={{ flex: 1, minWidth: 220 }} placeholder="سبب الاعتماد بالفرق" value={reason} onChange={(e) => setReason(e.target.value)} />}
          <button className="acc-btn ok" disabled={busy || !canApprove || hard.length > 0 || (needsOverride && !reason.trim())}
            onClick={() => run(`/api/hesabat/kasha/${id}/approve`, { override: needsOverride ? reason : null }, 'اتعتمدت: القيد وحركات البضاعة اتسجلوا')}>اعتماد الكاشة</button>
        </div>
      </div>
    </div>
  )
}
