import { rpc } from '@/lib/acc'
import { handler } from '../../_util'

export const dynamic = 'force-dynamic'

export const GET = handler<{ params: Promise<{ id: string }> }>(async (_req, _user, { params }) => {
  return rpc('acc_kasha_get', { p_id: (await params).id })
})
