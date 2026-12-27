'use client'
// StockPanel.tsx — מלאי הביגוד לפי דגם ומידה. בני מקליד כמה אפשר למכור עכשיו;
// מה שנמכר באתר יורד לבד. ליד כל מידה מופיע כמה כבר הוזמן מראש, כדי שלא
// ימכרו בטעות חולצות ששמורות להזמנות המוקדמות.
import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import { supabase } from '@/lib/supabase'
import { HIDDEN_TSHIRT_SLUGS } from '@/lib/tshirt-hidden'

type Product = { slug: string; name: string; sizes: string[]; preorder_active: boolean; on_sale: boolean }
type Order = { product_slug: string; size: string; quantity: number; from_stock: boolean }
type StockRow = { product_slug: string; size: string; available: number; sold: number; held: number }

const keyOf = (slug: string, size: string) => `${slug}|${size}`

async function api(method: 'GET' | 'PUT', body?: unknown): Promise<{ ok: boolean; stock?: StockRow[]; error?: string }> {
  const { data: { session } } = await supabase.auth.getSession()
  try {
    const res = await fetch('/api/admin/tshirt-stock', {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` },
      body: body ? JSON.stringify(body) : undefined,
    })
    return await res.json()
  } catch {
    return { ok: false, error: 'אין חיבור לשרת. נסו שוב.' }
  }
}

const small: CSSProperties = { fontSize: 11, color: '#7a8f7d' }

export default function StockPanel({ products, orders }: { products: Product[]; orders: Order[] }) {
  const [rows, setRows] = useState<StockRow[] | null>(null)
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')

  const load = useCallback(() => {
    api('GET').then((d) => {
      if (d.ok) setRows(d.stock ?? [])
      else setMsg(d.error ?? 'טעינת המלאי נכשלה')
    })
  }, [])
  useEffect(() => { load() }, [load])

  const byKey = new Map((rows ?? []).map((r) => [keyOf(r.product_slug, r.size), r]))
  const preordered = new Map<string, number>()
  for (const o of orders) {
    if (o.from_stock) continue
    const k = keyOf(o.product_slug, o.size)
    preordered.set(k, (preordered.get(k) ?? 0) + o.quantity)
  }

  const changes = Object.entries(draft).filter(([, v]) => v.trim() !== '')
  const invalid = changes.some(([, v]) => !/^\d{1,4}$/.test(v.trim()))

  async function save() {
    setMsg('')
    setSaving(true)
    const items = changes.map(([k, v]) => {
      const [product_slug, size] = k.split('|')
      return { product_slug, size, available: Number(v) }
    })
    const d = await api('PUT', { items })
    setSaving(false)
    if (!d.ok) { setMsg(d.error ?? 'שמירת המלאי נכשלה'); return }
    setRows(d.stock ?? [])
    setDraft({})
    setMsg('המלאי נשמר ומעודכן באתר.')
  }

  const canSave = changes.length > 0 && !invalid && !saving

  return (
    <div style={{ background: '#141716', border: '1px solid #252b27', borderRadius: 12, padding: 14, marginBottom: 14 }}>
      <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 4 }}>📦 מלאי למכירה באתר</div>
      <p style={{ color: '#7a8f7d', fontSize: 12, margin: '0 0 12px', lineHeight: 1.6 }}>
        מקלידים כמה אפשר למכור עכשיו מכל מידה, בלי החולצות ששמורות למי שהזמין מראש. כל מכירה באתר יורדת לבד.
      </p>
      {products.filter((p) => !HIDDEN_TSHIRT_SLUGS.includes(p.slug)).map((p) => (
        <div key={p.slug} style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 13, fontWeight: 800, color: '#b5e853', marginBottom: 6 }}>
            {p.name}
            {!p.on_sale && <span style={{ ...small, fontWeight: 400 }}> · סגור להזמנות, נפתח בסימון "פתוח להזמנות" בהגדרות המוצר</span>}
            {p.preorder_active && <span style={{ ...small, fontWeight: 400 }}> · בהזמנה מוקדמת, המלאי עוד לא בשימוש</span>}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(76px, 1fr))', gap: 6 }}>
            {p.sizes.map((size) => {
              const k = keyOf(p.slug, size)
              const row = byKey.get(k)
              const pre = preordered.get(k) ?? 0
              return (
                <div key={size} style={{ background: '#0d0f0e', border: '1px solid #252b27', borderRadius: 8, padding: 8, textAlign: 'center' }}>
                  <label style={{ fontSize: 12, color: '#7a8f7d', fontWeight: 700 }}>
                    {size}
                    <input
                      inputMode="numeric"
                      placeholder={row ? String(row.available) : '—'}
                      value={draft[k] ?? ''}
                      onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value }))}
                      style={{
                        display: 'block', width: '100%', boxSizing: 'border-box', margin: '4px 0', background: '#141716',
                        border: `1px solid ${draft[k]?.trim() ? '#b5e853' : '#252b27'}`, borderRadius: 6, textAlign: 'center',
                        color: '#e8efe9', fontSize: 18, fontWeight: 800, padding: '4px 0', fontFamily: 'Heebo, Arial, sans-serif',
                      }}
                    />
                  </label>
                  {row && row.available < 0 && <div style={{ fontSize: 11, color: '#ff8f6b', fontWeight: 700 }}>חסרות {-row.available}</div>}
                  {row && row.sold > 0 && <div style={small}>נמכרו {row.sold}</div>}
                  {row && row.held > 0 && <div style={small}>בתשלום {row.held}</div>}
                  {pre > 0 && <div style={small}>מראש {pre}</div>}
                </div>
              )
            })}
          </div>
        </div>
      ))}
      <button
        onClick={save}
        disabled={!canSave}
        style={{
          width: '100%', background: canSave ? '#b5e853' : 'transparent', color: canSave ? '#0d0f0e' : '#7a8f7d',
          border: `1px solid ${canSave ? '#b5e853' : '#252b27'}`, borderRadius: 8, padding: '10px 12px',
          fontSize: 13, fontWeight: 700, fontFamily: 'Heebo, Arial, sans-serif', cursor: canSave ? 'pointer' : 'default',
        }}
      >
        {saving ? 'שומר...' : invalid ? 'כמות חייבת להיות מספר שלם' : changes.length ? `שמירת ${changes.length} שינויים במלאי` : 'אין שינויים'}
      </button>
      {msg && <p role="status" style={{ fontSize: 13, margin: '10px 0 0' }}>{msg}</p>}
    </div>
  )
}
