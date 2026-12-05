/**
 * دخول نظام الحسابات (/hesabat): مستخدم وباسورد من acc.app_user في القاعدة (bcrypt).
 * الكوكي: <رقم المستخدم>.<ينتهي إمتى>.<توقيع HMAC بسر السيرفر>. فالـ middleware بيتأكد منها من غير ما يكلم القاعدة،
 * والصفحات بتجيب المستخدم ودوره من القاعدة (لو اتوقف، بيتقفل عليه فورًا).
 * الملف ده بيشتغل على Edge (الـ middleware)، فمفيش هنا imports من Node.
 */

export const ACC_COOKIE = 'omda_acc'
export const ACC_MAX_AGE = 60 * 60 * 12 // 12 ساعة: وردية شغل

export function accSecret() {
  // أسماء صريحة (Edge ما بيقراش الاسم المتركّب)
  return (process.env.ACC_SECRET || process.env.OMDA_ACC_SECRET || '').trim()
}

async function hmac(secret: string, text: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(text))
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('')
}

function same(a: string, b: string) {
  if (a.length !== b.length) return false
  let d = 0
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return d === 0
}

export async function accToken(userId: number, now = Date.now()) {
  const secret = accSecret()
  if (secret.length < 16) throw new Error('ACC_SECRET is not configured')
  const exp = Math.floor(now / 1000) + ACC_MAX_AGE
  const body = `${userId}.${exp}`
  return `${body}.${await hmac(secret, `omda-acc:${body}`)}`
}

/** رقم المستخدم لو الكوكي سليمة ولسه صالحة، وإلا null. */
export async function accUserId(cookie: string | undefined, now = Date.now()): Promise<number | null> {
  const secret = accSecret()
  if (!cookie || secret.length < 16) return null
  const [id, exp, sig] = cookie.split('.')
  if (!id || !exp || !sig || !/^\d+$/.test(id) || !/^\d+$/.test(exp)) return null
  if (Number(exp) * 1000 < now) return null
  if (!same(sig, await hmac(secret, `omda-acc:${id}.${exp}`))) return null
  return Number(id)
}
