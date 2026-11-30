import { APP_HTML } from '@/raees/app'

export const dynamic = 'force-dynamic'

/** واجهة المنصة: صفحة واحدة (هيكل وتصميم مروان + شاشات الداتا الحقيقية). بتتولد من tools/route-dashboard/site في omda-ai. */
export function GET() {
  return new Response(APP_HTML, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY' },
  })
}
