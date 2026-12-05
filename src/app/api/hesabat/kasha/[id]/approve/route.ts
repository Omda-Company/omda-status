import { rpc } from '@/lib/acc'
import { handler } from '../../../_util'

export const dynamic = 'force-dynamic'

export const POST = handler<{ params: Promise<{ id: string }> }>(async (req, user, { params }) => {
  const body = await req.json().catch(() => ({}))
  return rpc('acc_kasha_approve', { p_id: (await params).id, p_user: user.id, p_override: body.override || null })
})
