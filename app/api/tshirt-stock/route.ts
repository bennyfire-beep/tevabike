import { NextResponse } from 'next/server'
// PREVIEW ONLY: example numbers
export const dynamic = 'force-dynamic'
export async function GET() {
  return NextResponse.json({ stock: {
    short: { XXS: 0, XS: 2, S: 5, M: 1, L: 4, XL: 0, XXL: 3, XXXL: 1 },
    long_plain: { XXS: 1, XS: 0, S: 3, M: 6, L: 2, XL: 4, XXL: 0, XXXL: 0 },
    long_tvb_gradient: { XXS: 0, XS: 0, S: 0, M: 0, L: 0, XL: 0, XXL: 0, XXXL: 0 },
  } })
}
