import 'server-only'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { supabaseConfig } from '@/lib/data'
import { ACC_COOKIE, accUserId } from '@/lib/acc-auth'

/**
 * نظام الحسابات: كل قراية وكتابة عن طريق دوال public.acc_* في القاعدة (security definer، وservice_role بس).
 * المفتاح السري على السيرفر بس، والمتصفح عمره ما بيكلم القاعدة.
 * المواصفة: docs/accounting.md
 */

export type Role = 'entry' | 'reviewer' | 'admin'
export type User = { id: number; name: string; role: Role }

export class RpcError extends Error {
  constructor(message: string, public status: number, public code?: string, public detail?: unknown) {
    super(message)
  }
}

export async function rpc<T = unknown>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { url, key, ready } = supabaseConfig()
  if (!ready) throw new RpcError('القاعدة مش متظبطة على السيرفر', 503)
  const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
    cache: 'no-store',
  })
  const text = await res.text()
  const body = text ? JSON.parse(text) : null
  if (!res.ok) {
    let detail: unknown = body?.details
    try { detail = typeof body?.details === 'string' ? JSON.parse(body.details) : body?.details } catch { /* نص عادي */ }
    throw new RpcError(body?.message || `rpc ${fn} ${res.status}`, res.status, body?.code, detail)
  }
  return body as T
}

/** المستخدم الحالي من الكوكي + القاعدة (لو اتوقف، بيرجع null). */
export async function currentUser(): Promise<User | null> {
  const id = await accUserId((await cookies()).get(ACC_COOKIE)?.value)
  if (!id) return null
  return rpc<User | null>('acc_user_get', { p_id: id })
}

/** للصفحات: لو مفيش مستخدم، على صفحة الدخول. */
export async function requireUser(): Promise<User> {
  const u = await currentUser()
  if (!u) redirect('/hesabat/login')
  return u
}

export const can = {
  approve: (u: User) => u.role === 'reviewer' || u.role === 'admin',
  unapprove: (u: User) => u.role === 'admin',
}

/** رسالة الخطأ للمستخدم بالعربي، من غير تفاصيل القاعدة. */
export function errorMessage(e: unknown) {
  if (e instanceof RpcError) {
    if (e.code === '42501') return 'الصلاحية دي مش ليك'
    if (e.code === '55000') return e.message.includes('already approved') ? 'الكاشة معتمدة أصلًا' : e.message.includes('not approved') ? 'الكاشة مش معتمدة' : 'الكاشة معتمدة: لازم إلغاء الاعتماد الأول'
    if (e.code === '23514') return 'فيه فحوصات مانعة لسه ما اتحلتش'
    if (e.code === '22023') return 'بيانات ناقصة'
    if (e.code === 'P0002') return 'الكاشة مش موجودة'
    if (e.status === 503) return e.message
  }
  return 'حصلت مشكلة، جرب تاني'
}
