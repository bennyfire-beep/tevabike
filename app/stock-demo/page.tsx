// PREVIEW ONLY
import StockPanel from '../admin/coordinator/tshirt-orders/StockPanel'
const sizes = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL']
export default function Page() {
  return (
    <div dir="rtl" style={{ background: '#0d0f0e', color: '#e8efe9', minHeight: '100vh', padding: 16, fontFamily: 'Heebo, Arial, sans-serif' }}>
      <div style={{ maxWidth: 700, margin: '0 auto' }}>
        <p style={{ color: '#e8c547', fontWeight: 700 }}>גרסת תצוגה: המספרים לדוגמה בלבד</p>
        <StockPanel
          products={[
            { slug: 'long_plain', name: 'חולצה ארוכה', sizes, preorder_active: false },
            { slug: 'short', name: 'חולצה קצרה', sizes, preorder_active: false },
            { slug: 'long_tvb_gradient', name: 'חולצה ארוכה — עיצוב TvB', sizes, preorder_active: false },
          ]}
          orders={[
            { product_slug: 'short', size: 'M', quantity: 2, from_stock: false },
            { product_slug: 'long_plain', size: 'L', quantity: 1, from_stock: false },
          ]}
        />
      </div>
    </div>
  )
}
