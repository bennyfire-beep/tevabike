// ============================================================
// נתיב: lib/shrink-image.ts
// מקטין תמונה בדפדפן לפני העלאה. צילום מנייד מגיע ל-3 עד 8MB,
// ו-Vercel דוחה בקשה מעל 4.5MB. קובץ שאינו תמונה (PDF), תמונה קטנה,
// או תמונה שהדפדפן לא יודע לפענח (HEIC בכרום) — חוזרים כמו שהם.
// ============================================================

const SMALL_ENOUGH = 1.5 * 1024 * 1024
const MAX_SIDE = 2200 // מספיק כדי שהכיתוב בדרכון יישאר קריא

export async function shrinkImage(file: File): Promise<File> {
  if (!file.type.startsWith('image/')) return file
  const heic = file.type === 'image/heic' || file.type === 'image/heif' // לא נפתח ברוב המחשבים
  if (!heic && file.size <= SMALL_ENOUGH) return file
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bmp.width * scale)
    canvas.height = Math.round(bmp.height * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height)
    bmp.close()
    const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/jpeg', 0.85))
    if (!blob || (!heic && blob.size >= file.size)) return file
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' })
  } catch {
    return file
  }
}
