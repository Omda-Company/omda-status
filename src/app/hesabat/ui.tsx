/** أدوات عرض صغيرة للحسابات: أرقام بالعربي، وتاريخ، وحالة. */

export const n = (v: unknown, digits = 2) => {
  const x = Number(v ?? 0)
  if (!Number.isFinite(x)) return '—'
  return x.toLocaleString('ar-EG', { maximumFractionDigits: digits })
}

export const N = ({ v, sign = false }: { v: unknown; sign?: boolean }) => {
  const x = Number(v ?? 0)
  return <span className={sign && x !== 0 ? (x > 0 ? 'neg' : 'pos') : undefined}>{n(x)}</span>
}

export const day = (iso?: string | null) =>
  iso ? new Date(iso.slice(0, 10) + 'T12:00:00').toLocaleDateString('ar-EG', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '—'

export const Status = ({ s }: { s: string }) => <span className={`tag ${s}`}>{s === 'approved' ? 'معتمدة' : 'مسودة'}</span>

/** تاريخ النهارده بتوقيت القاهرة (YYYY-MM-DD). */
export const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())

export const monthStart = () => today().slice(0, 8) + '01'

export const ACCOUNTS: Record<string, string> = {
  '1100': 'خزينة الفرع (نقدية)',
  '1110': 'فودافون كاش',
  '1200': 'العملاء (آجل)',
  '1300': 'عهدة المندوب',
  '1490': 'فروق كاشة',
  '4100': 'المبيعات',
  '4190': 'خصم مسموح به',
}
