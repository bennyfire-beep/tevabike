import { NextResponse } from 'next/server'
// PREVIEW ONLY: example numbers, saves nothing
export const dynamic = 'force-dynamic'
const stock = [
  { product_slug: 'short', size: 'S', available: 5, sold: 2, held: 0 },
  { product_slug: 'short', size: 'M', available: 1, sold: 4, held: 1 },
  { product_slug: 'short', size: 'L', available: 4, sold: 0, held: 0 },
  { product_slug: 'short', size: 'XL', available: 0, sold: 3, held: 0 },
]
export async function GET() { return NextResponse.json({ ok: true, stock }) }
export async function PUT() { return NextResponse.json({ ok: false, error: 'גרסת תצוגה: לא נשמר' }) }
