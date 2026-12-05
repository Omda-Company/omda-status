import { SHEET_HTML } from '@/hesabat/sheet'

export const dynamic = 'force-dynamic'

/** شاشة إدخال الكاشة (نسخة الورقة). مولّدة من src/hesabat/sheet.html. */
export function GET() {
  return new Response(SHEET_HTML, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY' },
  })
}
