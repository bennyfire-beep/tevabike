import { createHash, randomUUID } from 'crypto'
import type { NextRequest } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'

// Shared by app/api/admin/agreements (Benny's side) and app/api/my-agreements
// (the employee's side). Server only.

export const AGREEMENTS_BUCKET = 'employment-agreements'

/** The tables do not exist yet: the migration has not run. */
export const notMigrated = (e: { code?: string } | null) => !!e && ['PGRST205', '42P01'].includes(e.code ?? '')

/** The PNG the signature pad produced, or null when it is missing or not one. */
export function signatureBytes(raw: unknown): Buffer | null {
  const s = String(raw ?? '')
  if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(s) || s.length > 400_000) return null
  return Buffer.from(s.split(',')[1], 'base64')
}

export async function storeSignature(db: SupabaseClient, folder: string, bytes: Buffer): Promise<string> {
  const path = `${folder}/${randomUUID()}.png`
  const { error } = await db.storage.from(AGREEMENTS_BUCKET).upload(path, bytes, { contentType: 'image/png', upsert: false })
  if (error) throw new Error('signature upload failed: ' + error.message)
  return path
}

export async function signatureUrl(db: SupabaseClient, path: string | null): Promise<string | null> {
  if (!path) return null
  const { data } = await db.storage.from(AGREEMENTS_BUCKET).createSignedUrl(path, 600)
  return data?.signedUrl ?? null
}

/** Where the signature came from, kept with the signed document as evidence. */
export function signerOf(req: NextRequest) {
  return {
    signer_ip: (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || null,
    signer_user_agent: (req.headers.get('user-agent') ?? '').slice(0, 300) || null,
  }
}

/** Fingerprint of exactly what was signed, by whom, when, and with what drawing. */
export function contractHash(text: string, parts: (string | null)[], signature: Buffer): string {
  return createHash('sha256').update(text).update('\n--\n').update(parts.map((p) => p ?? '').join('|') + '|').update(signature).digest('hex')
}

export const sameName = (a: string, b: string) => a.trim().replace(/\s+/g, ' ') === b.trim().replace(/\s+/g, ' ')

export const ilTime = (iso: string) => new Date(iso).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem' })

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/** Never throws: what was signed is already saved, the mail is only a copy. */
export async function sendMail(to: string[], subject: string, intro: string, text?: string, hash?: string) {
  const key = process.env.RESEND_API_KEY
  if (!key || !to.length) return
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'Teva Bike <leads@mail.tevabike.com>', to, subject,
        html: `<div dir="rtl" style="font-family:Arial,sans-serif"><p style="white-space:pre-wrap">${esc(intro)}</p>${
          text ? `<pre style="white-space:pre-wrap;font-family:Arial,sans-serif;font-size:13px;line-height:1.6;background:#f6f6f6;padding:14px;border-radius:8px">${esc(text)}</pre>` : ''
        }${hash ? `<p style="font-size:11px;color:#888">טביעת אצבע של המסמך (SHA-256): ${hash}</p>` : ''}</div>`,
      }),
    })
    if (!res.ok) console.error('[agreements] mail failed:', res.status, await res.text())
  } catch (e) {
    console.error('[agreements] mail failed:', e)
  }
}
