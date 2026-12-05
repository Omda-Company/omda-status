import { rpc } from '@/lib/acc'
import { handler } from '../_util'

export const dynamic = 'force-dynamic'

/** عميل أو صنف جديد من شاشة المراجعة. */
export const POST = handler(async (req, user) => {
  const b = await req.json()
  if (b.kind === 'customer') return rpc('acc_customer_add', { p_name: b.name, p_branch: b.branch ?? null, p_alias: b.alias ?? null, p_user: user.id })
  if (b.kind === 'product') return rpc('acc_product_add', { p_name: b.name, p_price: b.price === '' || b.price == null ? null : Number(b.price), p_alias: b.alias ?? null, p_user: user.id })
  if (b.kind === 'rep') return rpc('acc_rep_add', { p_name: b.name, p_branch: b.branch || null, p_alias: b.alias ?? null, p_user: user.id })
  throw new Error('kind')
})
