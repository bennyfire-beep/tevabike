// The bot's voice from ElevenLabs: Nimrod, an Israeli man. On only where
// BOT_VOICE_API_KEY exists; without it, or when it fails, the phone's own free
// voice speaks. Nothing is stored here and the texts are not logged.

import { pronounce } from '@/lib/bot/pronounce'

const VOICE = 'ZiofZHcEBTn5sRySe5h8'
const MODEL = 'eleven_v4_turbo'
const urlFor = (format: string) => `wss://api.elevenlabs.io/v1/text-to-dialogue/stream-input?model_id=${MODEL}&output_format=${format}&language_code=he`
export const MAX_SAY = 420

export const studioKey = () => process.env.BOT_VOICE_API_KEY || null

/** The bot's text without links, signs and anyone's phone number and mail, spelled the way it is said. */
export const forVoice = (s: string) => pronounce(s
  .replace(/https?:\/\/\S+/g, '')
  .replace(/\S+@\S+\.\S+/g, 'המייל שעל המסך')
  .replace(/(?:\+?972|0)[\s-]?\d(?:[\s-]?\d){5,}/g, 'המספר שעל המסך')
  .replace(/[\p{Extended_Pictographic}\u200d\ufe0f*#]/gu, '')
  .replace(/[ \t]+/g, ' ').trim().slice(0, MAX_SAY))

/** The whole sentence as an mp3. null: it could not be spoken. */
export function sayInStudio(text: string, key: string, open: (url: string) => WebSocket = (u) => new WebSocket(u), format = 'mp3_44100_64'): Promise<Buffer | null> {
  return new Promise((resolve) => {
    const parts: Buffer[] = []
    let over = false
    let ws: WebSocket
    const end = (why?: string) => {
      if (over) return
      over = true
      clearTimeout(t)
      if (why) console.error('[bot/say]', why)
      try { ws?.close() } catch { /* closed */ }
      resolve(!why && parts.length ? Buffer.concat(parts) : null)
    }
    const t = setTimeout(() => end('took too long'), 12_000)
    try { ws = open(urlFor(format)) } catch { end('no connection'); return }
    ws.onopen = () => {
      ws.send(JSON.stringify({ voices: [VOICE], xi_api_key: key }))
      ws.send(JSON.stringify({ inputs: [{ text: `${text} `, voice_id: VOICE }] }))
      ws.send(JSON.stringify({ close_socket: true }))
    }
    ws.onmessage = (e) => {
      try {
        const m = JSON.parse(String(e.data))
        // Only the provider's short code, never its message: it may repeat the text.
        if (m.error) { end(`provider answered ${String(m.error).replace(/[^\w-]/g, '').slice(0, 40)}`); return }
        if (typeof m.audio === 'string' && m.audio) parts.push(Buffer.from(m.audio, 'base64'))
        if (m.is_final) end()
      } catch { end('an answer that could not be read') }
    }
    ws.onerror = () => end('no connection')
    // Cut before the end: half a sentence is not played.
    // The close code says why (1008: the key was refused); the reason only when it is a bare code word.
    ws.onclose = (e) => end(`closed early ${e?.code ?? ''} ${/^[a-z_]{3,40}$/.test(e?.reason ?? '') ? e.reason : ''}`.trim())
  })
}
