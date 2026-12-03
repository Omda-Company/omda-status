import { NextResponse } from 'next/server'
import { supabaseConfig } from '@/lib/data'

export const dynamic = 'force-dynamic'

/**
 * عروض «معمل العروض» المحفوظة: الجدول public.raees_offer (omda-ai/supabase/migrations/20261203000002_raees_offer_lab.sql).
 * الـ middleware بيتأكد من دخول الريس قبل ما يوصل هنا، والمفتاح السري على السيرفر بس. والحذف ناعم (deleted_at).
 */
const H = { 'Cache-Control': 'no-store' }
const COLS = 'id,name,branch,offer,calc,created_at'

async function db(path: string, init: RequestInit = {}) {
  const { url, key, ready } = supabaseConfig()
  if (!ready) return null
  return fetch(`${url}/rest/v1/${path}`, {
    ...init,
    cache: 'no-store',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(init.headers || {}) },
  })
}

export async function GET() {
  const res = await db(`raees_offer?select=${COLS}&deleted_at=is.null&order=created_at.desc&limit=200`)
  if (!res) return NextResponse.json({ error: 'not configured' }, { status: 503, headers: H })
  if (!res.ok) return NextResponse.json({ error: `db ${res.status}` }, { status: 502, headers: H })
  return NextResponse.json({ items: await res.json() }, { headers: H })
}

export async function POST(req: Request) {
  const raw = await req.text()
  if (raw.length > 80_000) return NextResponse.json({ error: 'too large' }, { status: 413, headers: H })
  let b: { name?: unknown; branch?: unknown; offer?: unknown; calc?: unknown }
  try { b = JSON.parse(raw) } catch { return NextResponse.json({ error: 'bad json' }, { status: 400, headers: H }) }
  const name = typeof b.name === 'string' ? b.name.trim().slice(0, 120) : ''
  const branch = typeof b.branch === 'string' ? b.branch.slice(0, 40) : null
  const isObj = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v)
  if (!name || !isObj(b.offer)) return NextResponse.json({ error: 'name and offer required' }, { status: 400, headers: H })
  const res = await db(`raees_offer?select=${COLS}`, { method: 'POST', body: JSON.stringify({ name, branch, offer: b.offer, calc: isObj(b.calc) ? b.calc : null }) })
  if (!res) return NextResponse.json({ error: 'not configured' }, { status: 503, headers: H })
  if (!res.ok) return NextResponse.json({ error: `db ${res.status}` }, { status: 502, headers: H })
  const [item] = await res.json()
  return NextResponse.json({ item }, { headers: H })
}

export async function DELETE(req: Request) {
  const id = new URL(req.url).searchParams.get('id') || ''
  if (!/^[0-9]{1,18}$/.test(id)) return NextResponse.json({ error: 'bad id' }, { status: 400, headers: H })
  const res = await db(`raees_offer?id=eq.${id}&deleted_at=is.null`, { method: 'PATCH', body: JSON.stringify({ deleted_at: new Date().toISOString() }) })
  if (!res) return NextResponse.json({ error: 'not configured' }, { status: 503, headers: H })
  if (!res.ok) return NextResponse.json({ error: `db ${res.status}` }, { status: 502, headers: H })
  return NextResponse.json({ ok: true }, { headers: H })
}
