// Server-only: reading a gift card by its code (service role).
import { adminDb } from '@/lib/admin-api'
import { isCode } from '@/lib/payment-links'
import { balanceOf, type GiftStatus } from '@/lib/gift-cards'

export type PublicGift = {
  code: string; amount: number; balance: number; status: GiftStatus
  recipient_name: string; from_name: string; message: string | null; expires_at: string | null
}

/** What anyone holding the link may see: no buyer contact details. Throws when the database cannot be read. */
export async function getGiftByCode(code: string): Promise<PublicGift | null> {
  if (!isCode(code)) return null
  const db = adminDb()
  if (!db) throw new Error('server_misconfigured')
  const { data, error } = await db
    .from('gift_cards')
    .select('code, amount, status, recipient_name, from_name, message, expires_at, gift_card_redemptions(amount)')
    .eq('code', code)
    .maybeSingle()
  if (error) throw new Error(`[gift] read failed: ${error.message}`)
  if (!data) return null
  const { gift_card_redemptions, ...card } = data
  return { ...card, amount: Number(card.amount), balance: balanceOf(card.amount, gift_card_redemptions) }
}
