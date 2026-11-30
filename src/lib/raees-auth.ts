/**
 * دخول منصة الريس (/raees): باسورد خاص بيه، منفصل عن باسورد لوحة الإدارة.
 * نفس طريقة auth.ts: الكوكي فيها بصمة من السر والباسورد، ولو أي واحد فيهم اتغير، الكوكيز القديمة بتبطل.
 * ولو المتغيرات مش متظبطة، المنصة بتفضل مقفولة.
 */
import { same } from '@/lib/auth'

export const RAEES_COOKIE = 'omda_raees'
export const RAEES_MAX_AGE = 60 * 60 * 24 * 30 // 30 يوم

export function raeesConfig() {
  // أسماء صريحة (Edge ما بيقراش الاسم المتركّب)
  const password = (process.env.RAEES_PASSWORD || process.env.OMDA_RAEES_PASSWORD || '').trim()
  const secret = (process.env.RAEES_SECRET || process.env.OMDA_RAEES_SECRET || '').trim()
  return { password, secret, ready: password.length >= 8 && secret.length >= 16 }
}

async function sha256(text: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')
}

export async function raeesToken(password: string, secret: string) {
  return sha256(`omda-raees:${secret}:${password}`)
}

export async function isRaees(cookie: string | undefined) {
  const { ready, password, secret } = raeesConfig()
  if (!ready || !cookie) return false
  return same(cookie, await raeesToken(password, secret))
}

export { same }
