// Trip-update WhatsApp consent: shown on every paid registration form.
// Unchecked by default. Without it, updates go by email only.
// Stored per registration as `whatsapp_consent` (true/false) + `whatsapp_consent_at`.
//
// This is separate from the marketing opt-in in lib/whatsapp-optin.ts
// (offers and news from Teva Bike); this one covers updates about the event
// the rider just paid for.

export const WHATSAPP_CONSENT_LABEL =
  'אני מאשר/ת לקבל עדכונים על הטיול בוואטסאפ. בלי אישור, העדכונים יישלחו רק במייל.'

export function whatsappConsentFields(accepted: boolean) {
  return {
    whatsapp_consent: accepted,
    whatsapp_consent_at: new Date().toISOString(), // when the choice (yes or no) was made
  }
}
