import { rpc } from '@/lib/acc'
import { handler } from '../_util'

export const dynamic = 'force-dynamic'

/** حفظ كاشة (جديدة أو مسودة موجودة). الخانات بنفس مفاتيح شاشة الإدخال. */
export const POST = handler(async (req, user) => {
  const body = await req.json()
  const payload = { id: body.id || undefined, values: body.values ?? {}, extracted: body.extracted, unresolved_doubt: body.unresolvedDoubt }
  return rpc('acc_kasha_save', { payload, p_user: user.id })
})
