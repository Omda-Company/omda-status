// بيحوّل src/hesabat/sheet.html (شاشة إدخال الكاشة) لـ src/hesabat/sheet.ts عشان الـ route يرجّعها من غير قراية ملفات على Vercel.
// الأصل: omda-ai/tools/cash-entry/index.html، والنسخة دي متعدلة للموقع (الحفظ في القاعدة، ومن غير عينات حقيقية).
import { readFileSync, writeFileSync } from 'node:fs'
const html = readFileSync(new URL('../src/hesabat/sheet.html', import.meta.url), 'utf8')
writeFileSync(new URL('../src/hesabat/sheet.ts', import.meta.url),
  '// مولّد من src/hesabat/sheet.html بـ scripts/build-sheet.mjs. ما تعدلش هنا.\nexport const SHEET_HTML = ' + JSON.stringify(html) + '\n')
console.log('sheet.ts', html.length)
