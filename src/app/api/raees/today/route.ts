import { NextResponse } from 'next/server'
import { supabaseConfig } from '@/lib/data'

export const dynamic = 'force-dynamic'

/**
 * أرقام اليوم الأولية لمنصة الريس: الدالة public.raees_today في القاعدة (omda-ai/supabase/migrations/20261203000001_raees_today.sql).
 * بترجّع العدد والقيمة والفروع وأكواد العملاء بس، من غير أسامي ولا تليفونات. والمفتاح السري على السيرفر بس.
 * الـ middleware بيتأكد من دخول الريس قبل ما يوصل هنا.
 */
export async function GET() {
  const { url, key, ready } = supabaseConfig()
  const headers = { 'Cache-Control': 'no-store' }
  if (!ready) return NextResponse.json({ error: 'not configured' }, { status: 503, headers })
  const res = await fetch(`${url}/rest/v1/rpc/raees_today`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: '{}',
    cache: 'no-store',
  })
  if (!res.ok) return NextResponse.json({ error: `db ${res.status}` }, { status: 502, headers })
  return NextResponse.json(await res.json(), { headers })
}
