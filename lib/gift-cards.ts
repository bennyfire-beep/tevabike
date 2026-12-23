// Gift cards: shared by /gift, its API and the coordinator screen. Safe to
// import from the client.

export const MIN_GIFT = 50
export const MAX_GIFT = 5000
export const MAX_GIFT_NAME = 40
export const MAX_GIFT_MESSAGE = 200
export const VALID_YEARS = 5 // the legal minimum for תו קנייה

export const PRESETS = [200, 300, 500, 1000] as const

// What a card pays for. The parts shop is left out: that money
// belongs to another business.
export const GOOD_FOR = 'חוגים, מחנות, סדנאות, טיולי רכיבה וביגוד המועדון'

export type GiftStatus = 'pending' | 'active' | 'cancelled'

export type Redemption = { id: string; created_at: string; amount: number; note: string }

export type GiftCard = {
  id: string
  code: string
  created_at: string
  amount: number
  status: GiftStatus
  buyer_name: string
  buyer_email: string
  buyer_phone: string
  recipient_name: string
  from_name: string
  message: string | null
  paid_at: string | null
  expires_at: string | null
  document_number: string | null
  document_url: string | null
  gift_card_redemptions: Redemption[]
}

export const balanceOf = (amount: number, redemptions: { amount: number }[]) =>
  Math.round((Number(amount) - redemptions.reduce((s, r) => s + Number(r.amount), 0)) * 100) / 100

/** Whole shekels only. null when it is not an amount we sell. */
export function parseGiftAmount(v: unknown): number | null {
  const s = String(v ?? '').replace(/[,\s₪]/g, '')
  if (!/^\d+$/.test(s)) return null
  const n = Number(s)
  return n >= MIN_GIFT && n <= MAX_GIFT ? n : null
}

/** abcdefghjkmn → ABCD-EFGH-JKMN, easier to read over the phone. */
export const showCode = (code: string) => code.toUpperCase().match(/.{4}/g)!.join('-')

export const hebDate = (iso: string) =>
  new Date(iso).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'Asia/Jerusalem' })
