// Shared config for "ינואר בדרום" — 3-day riding trip 20–22.1.2027
// (app/yanuar-badarom + app/api/yanuar-badarom). Prices include VAT.

export const TRIP_SLUG = 'yanuar-badarom-2027'
export const TRIP_TITLE = 'ינואר בדרום'

export const ROOMS = {
  double: { label: 'חדר זוגי', price: 1600, catalog: 'SOUTH27-DBL' },
  single: { label: 'חדר יחיד', price: 2060, catalog: 'SOUTH27-SGL' },
} as const
export type Room = keyof typeof ROOMS

export const FOOD_OPTIONS = ['דגים', 'גבינות', 'כשר', 'צמחוני'] as const

export const isRoom = (v: unknown): v is Room => v === 'double' || v === 'single'
