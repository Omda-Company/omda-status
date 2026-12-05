import { rpc } from '@/lib/acc'
import { handler } from '../_util'

export const dynamic = 'force-dynamic'

/** ربط اسم مكتوب بخط الإيد بعميل أو صنف أو مندوب (وبيتطبق على كل المسودات). */
export const POST = handler(async (req, user) => {
  const b = await req.json()
  return rpc('acc_alias_add', { p_kind: b.kind, p_alias: b.alias, p_target: Number(b.target), p_user: user.id })
})
