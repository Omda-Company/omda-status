import { NextResponse } from 'next/server'
import { supabaseConfig } from '@/lib/data'

export const dynamic = 'force-dynamic'

/**
 * روابط مؤقتة (10 دقايق) لملفات المنصة في Supabase Storage (bucket خاص "raees").
 * الملفات نفسها ما بتعديش على السيرفر هنا (حدها 4.5 ميجا في Vercel)، والمتصفح بيحمّلها مباشرة بالرابط المؤقت.
 * الـ middleware بيتأكد من دخول الريس قبل ما يوصل هنا.
 * ?f=summary أو ?f=detail-HLW أو ?f=offers (معمل العروض، builds/offer-lab.md في omda-ai)
 */
export async function GET(req: Request) {
  const { url, key, ready } = supabaseConfig()
  if (!ready) return NextResponse.json({ error: 'not configured' }, { status: 503 })
  const f = new URL(req.url).searchParams.get('f') ?? 'summary'
  if (!/^(summary|offers|detail-[A-Z0-9]{2,4})$/.test(f)) return NextResponse.json({ error: 'bad file' }, { status: 400 })
  const res = await fetch(`${url}/storage/v1/object/sign/raees/${f}.json.gz`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ expiresIn: 600 }),
    cache: 'no-store',
  })
  if (!res.ok) return NextResponse.json({ error: `storage ${res.status}` }, { status: 502 })
  const { signedURL } = (await res.json()) as { signedURL: string }
  return NextResponse.json({ url: `${url}/storage/v1${signedURL}` }, { headers: { 'Cache-Control': 'no-store' } })
}
