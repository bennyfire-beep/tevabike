// האביזרים בחנות: עמוד /shop, קליטת ההזמנה וחיבורי ה-AI קוראים מכאן.

export type Product = {
  slug: string;
  brand: string;
  name: string;
  spec: string;
  price: number;
  marketPrice: number;
  variantLabel: string;
  variants: string[];
  image: string;
  // אופציונלי: תמונה ומק"ט ספציפיים לכל וריאנט (למשל רייז כידון). כשלא מוגדר
  // — נופלים חזרה לתמונת ה-image הכללית ולא מציגים מק"ט.
  variantImages?: Record<string, string>;
  variantSkus?: Record<string, string>;
};

// המחירים כאן לתצוגה. הסכום לתשלום נקבע לפי PRODUCT_PRICES ב-lib/shop-order-payment.ts.
export const PRODUCTS: Product[] = [
  {
    slug: "spank-spoon-35",
    brand: "SPANK",
    name: "כידון ספון 35",
    spec: 'קוטר 35 מ"מ · רוחב 800 מ"מ · שחור בלבד',
    price: 399,
    marketPrice: 450,
    variantLabel: "רייז",
    variants: ["40mm", "60mm"],
    image: "/spoon35m.webp",
    variantImages: {
      "40mm": "/spoon35-40mm.jpg.webp",
      "60mm": "/spoon35-60mm.jpg.webp",
    },
    variantSkus: {
      "40mm": "2115",
      "60mm": "2116",
    },
  },
  {
    slug: "spank-spike-33-grip",
    brand: "SPANK",
    name: "גריפים ספייק 33",
    spec: 'קוטר 33 מ"מ · Interlocking Column',
    price: 139,
    marketPrice: 149,
    variantLabel: "צבע",
    variants: ["כחול", "סגול", "שחור", "קרם"],
    image: "/SPIKE33MAIN123.webp",
    variantImages: {
      "כחול": "/spike33-blue.jpg.webp",
      "סגול": "/spike33-purple.jpg.webp",
      "קרם": "/spike33-cream.jpg.webp",
      // "שחור" נופל חזרה ל-image הכללי למעלה — אין תמונה נפרדת.
    },
    // TODO: מק"ט לכל צבע — עדיין חסר, תוסיף כשבני ישלח.
  },
  {
    slug: "spank-spoon-pedals",
    brand: "SPANK",
    name: "פדלים ספון",
    spec: 'ציר Chromoly · עובי 16 מ"מ · 20 פינים לאחיזה',
    price: 449,
    marketPrice: 495,
    variantLabel: "צבע",
    variants: ["אדום", "ירוק ליים"],
    image: "/spank%20pedal.webp",
    variantImages: {
      "אדום": "/spoon-pedals-red.jpg.webp",
      "ירוק ליים": "/spoon-pedals-lime.jpg.webp",
    },
    // מק"ט של מידת 100 מ"מ (יש גם 110 מ"מ עם מק"ט אחר — לא נתמך כרגע,
    // אין בחירת מידה באתר, רק צבע).
    variantSkus: {
      "אדום": "2007",
      "ירוק ליים": "2009",
    },
  },
  {
    slug: "ixs_carve_2_knee_guards",
    brand: "IXS",
    name: "מגיני רגל IXS CARVE 2.0",
    spec: "מגיני ברך/שוק מקצועיים · רצועות התאמה כפולות",
    price: 550,
    marketPrice: 590,
    variantLabel: "מידה",
    variants: ["S", "M", "L", "XL"],
    image:
      "https://fmxkkwunwzmrjsvejzub.supabase.co/storage/v1/object/public/product-images/ixs_carve_2_knee_guards/1788878130301-w5s25i.png",
  },
];

export const SHIPPING_COST = 35;
export const FREE_SHIPPING_THRESHOLD = 600;
