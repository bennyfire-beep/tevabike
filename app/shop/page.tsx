// app/shop/page.tsx — דף חנות טבע בייק (גרסה 5 — בחירה מרובה + תשלום ישיר בארבוקס)
"use client";

import { useState, useSyncExternalStore } from "react";
import TshirtSection from "./TshirtSection";
import PrivacyNotice from '@/components/PrivacyNotice'

const C = {
  brandText: '#F06BB5', // pink text on dark: 4.5:1 and up
  brand: "#D4288A",
  brandHover: "#B51E77",
  dark: "#0C1814",
  green: "#152A1E",
  greenMid: "#1F3D2A",
  offWhite: "#F5F2EE",
};

type Product = {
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

// סדר הקבוע הזה משמש גם לבניית מפתח הצירוף (COMBO) — אל תשנה סדר בלי לעדכן ARBOX_LINKS.
const PRODUCTS: Product[] = [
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

// קישורי תשלום בארבוקס לכל צירוף אפשרי (7 צירופי ה-SPANK המקוריים +
// מגיני IXS Carve בפני עצמם ובכל שילוב עם SPANK — 15 = 2^4-1 בסך הכל).
// אם יתווסף מוצר חמישי, יחסרו עוד קישורים — במקום כפתור תשלום שבור, פאנל
// התשלום מציג ללקוח הודעה לפנות בוואטסאפ כשאין קישור לצירוף שנבחר (ראו
// בדיקת payLink-חסר למטה).
const ARBOX_LINKS: Record<string, string> = {
  "spank-spoon-35": "https://arbox.link/Ww_B1s0m",
  "spank-spike-33-grip": "https://arbox.link/b47ZV4mf",
  "spank-spoon-pedals": "https://arbox.link/sJ4q7GJJ",
  "spank-spoon-35+spank-spike-33-grip": "https://arbox.link/Z3G-I2NI",
  "spank-spike-33-grip+spank-spoon-pedals": "https://arbox.link/argsWl45",
  "spank-spoon-35+spank-spoon-pedals": "https://arbox.link/irFHdfoU",
  "spank-spoon-35+spank-spike-33-grip+spank-spoon-pedals": "https://arbox.link/dVxDfHUx",
  "ixs_carve_2_knee_guards": "https://arbox.link/QxFoE0Rp",
  "spank-spoon-35+ixs_carve_2_knee_guards": "https://arbox.link/H2ItraEW",
  "spank-spike-33-grip+ixs_carve_2_knee_guards": "https://arbox.link/vZQBktuG",
  "spank-spoon-pedals+ixs_carve_2_knee_guards": "https://arbox.link/NwKvwYjf",
  "spank-spoon-35+spank-spike-33-grip+ixs_carve_2_knee_guards": "https://arbox.link/pV4qFGml",
  "spank-spike-33-grip+spank-spoon-pedals+ixs_carve_2_knee_guards": "https://arbox.link/XnS-Bn-I",
  "spank-spoon-35+spank-spoon-pedals+ixs_carve_2_knee_guards": "https://arbox.link/tWLuPcwy",
  "spank-spoon-35+spank-spike-33-grip+spank-spoon-pedals+ixs_carve_2_knee_guards":
    "https://arbox.link/YgJbrLTm",
};

function comboKey(slugs: string[]): string {
  return PRODUCTS.filter((p) => slugs.includes(p.slug))
    .map((p) => p.slug)
    .join("+");
}

const SHIPPING_COST = 35;
const FREE_SHIPPING_THRESHOLD = 600;

type Status = "idle" | "sending" | "done" | "error";

export default function ShopPage() {
  // קישור שגריר (?ref=YINON) או ?tab=tshirts — פותח ישר את טאב הביגוד.
  // בשרת אין URL (snapshot ריק), וב-hydration React עובר לערך מהדפדפן.
  const search = useSyncExternalStore(
    () => () => {},
    () => window.location.search,
    () => ""
  );
  const urlWantsTshirts = /[?&](ref=|tab=tshirts)/.test(search);
  const [tabChoice, setTab] = useState<"accessories" | "tshirts" | null>(null);
  const tab = tabChoice ?? (urlWantsTshirts ? "tshirts" : "accessories");
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [variantBySlug, setVariantBySlug] = useState<Record<string, string>>({});
  const [panelOpen, setPanelOpen] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  // אין יותר איסוף עצמי — כל הזמנה יוצאת במשלוח.
  const [form, setForm] = useState({
    customer_name: "",
    customer_phone: "",
    customer_email: "",
    marketing_optin: false,
    delivery_city: "",
    delivery_street: "",
    termsAccepted: false,
  });

  const selectedSlugs = PRODUCTS.filter((p) => selected[p.slug]).map((p) => p.slug);
  const selectedProducts = PRODUCTS.filter((p) => selected[p.slug]);
  const subtotal = selectedProducts.reduce((sum, p) => sum + p.price, 0);
  const shipping = subtotal > 0 && subtotal < FREE_SHIPPING_THRESHOLD ? SHIPPING_COST : 0;
  const total = subtotal + shipping;
  const key = comboKey(selectedSlugs);
  const payLink = ARBOX_LINKS[key];

  function toggle(slug: string) {
    setSelected((s) => ({ ...s, [slug]: !s[slug] }));
    setVariantBySlug((v) =>
      v[slug] ? v : { ...v, [slug]: PRODUCTS.find((p) => p.slug === slug)!.variants[0] }
    );
    setStatus("idle");
  }

  function set<K extends keyof typeof form>(k: K, v: (typeof form)[K]) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function submit() {
    if (selectedSlugs.length === 0) return;
    if (!payLink) {
      alert("הצירוף הזה עדיין לא זמין להזמנה. נסה שילוב אחר או פנה אלינו בוואטסאפ.");
      return;
    }
    if (!form.customer_name.trim() || !form.customer_phone.trim()) {
      alert("נא למלא שם וטלפון");
      return;
    }
    if (!form.delivery_city.trim() || !form.delivery_street.trim()) {
      alert("נא למלא עיר וכתובת למשלוח");
      return;
    }
    // חובה — בלי זה אין דרך לשלוח ללקוח אישור הזמנה עם פרטי המשלוח (הוא מקבל
    // רק חשבונית מארבוקס, שלא כוללת את זה).
    if (!form.customer_email.trim()) {
      alert("נא למלא אימייל — נשלח אליו אישור הזמנה עם פרטי המשלוח");
      return;
    }
    if (!form.termsAccepted) {
      alert("יש לאשר את תקנון האתר לפני מעבר לתשלום");
      return;
    }
    setStatus("sending");
    try {
      const res = await fetch("/api/shop-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: selectedProducts.map((p) => ({
            product_slug: p.slug,
            product_name: p.name,
            variant: variantBySlug[p.slug] || p.variants[0],
          })),
          customer_name: form.customer_name,
          customer_phone: form.customer_phone,
          customer_email: form.customer_email,
          marketing_optin: form.marketing_optin,
          fulfillment: "delivery",
          delivery_city: form.delivery_city,
          delivery_street: form.delivery_street,
          shipping_amount: shipping,
          total_amount: total,
        }),
      });
      if (res.ok) {
        setStatus("done");
        window.location.href = payLink;
      } else {
        setStatus("error");
      }
    } catch {
      setStatus("error");
    }
  }

  const input =
    "w-full rounded-lg p-3 outline-none border transition placeholder:opacity-60";
  const inputStyle = { background: C.dark, borderColor: C.greenMid, color: C.offWhite };

  return (
    <main dir="rtl" className="min-h-screen" style={{ background: C.dark, color: C.offWhite }}>
      <section className="relative overflow-hidden px-6 pt-16 pb-10 text-center">
        <div
          className="absolute inset-0"
          style={{ background: `radial-gradient(ellipse at top, ${C.brand}26, transparent 60%)` }}
        />
        <div className="relative max-w-2xl mx-auto space-y-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.png"
            alt="טבע בייק"
            style={{ height: 48, margin: "0 auto", display: "block" }}
          />
          <p className="font-bold tracking-widest text-sm" style={{ color: C.brandText }}>
            טבע בייק · חנות
          </p>
          <h1 className="text-4xl sm:text-5xl font-black leading-tight">
            הציוד שאנחנו אוהבים.
            <br />
            <span style={{ color: C.brandText }}>המחירים שאתם תאהבו.</span>
          </h1>
          <p className="text-lg leading-relaxed" style={{ color: "#D8E2DC" }}>
            בחרנו עבורכם את הפריטים שאנחנו בעצמנו רוכבים איתם — איכותיים, שימושיים ובמחירים משתלמים.
            <br />
            בחרו מה שמתאים לכם, הוסיפו לסל וצאו לרכיבה.
          </p>
        </div>
      </section>

      <div className="px-6 pb-2">
        <div className="max-w-4xl mx-auto flex gap-2 justify-center">
          {(
            [
              ["accessories", "אביזרים"],
              ["tshirts", "ביגוד"],
            ] as [typeof tab, string][]
          ).map(([value, label]) => (
            <button
              key={value}
              onClick={() => setTab(value)}
              aria-pressed={tab === value}
              className="rounded-xl px-6 py-2.5 font-black text-sm transition"
              style={
                tab === value
                  ? { background: C.brand, color: "#fff" }
                  : { background: C.green, color: "#9FB3A8", border: `1px solid ${C.greenMid}` }
              }
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === "tshirts" && <TshirtSection />}

      {tab === "accessories" && (
      <>
      <section className="px-6 pt-6 pb-8">
        <div className="max-w-4xl mx-auto grid sm:grid-cols-3 gap-5">
          {PRODUCTS.map((p) => {
            const isChecked = !!selected[p.slug];
            const currentVariant = variantBySlug[p.slug] || p.variants[0];
            const currentImage = p.variantImages?.[currentVariant] || p.image;
            const currentSku = p.variantSkus?.[currentVariant];
            const discountPct = Math.round(((p.marketPrice - p.price) / p.marketPrice) * 100);
            return (
              <div
                key={p.slug}
                className="rounded-2xl p-5 border flex flex-col text-center transition"
                style={{
                  background: C.green,
                  borderColor: isChecked ? C.brand : C.greenMid,
                }}
              >
                <label className="flex items-center justify-center gap-2 mb-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => toggle(p.slug)}
                    className="w-5 h-5 accent-current"
                    style={{ accentColor: C.brand }}
                  />
                  <span className="text-sm font-bold" style={{ color: "#D8E2DC" }}>
                    הוסף להזמנה
                  </span>
                </label>

                <div
                  className="mb-4 mx-auto rounded-xl overflow-hidden flex items-center justify-center"
                  style={{ width: "100%", aspectRatio: "1 / 1", background: C.dark }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={currentImage} alt={`${p.name} ${p.variantImages ? currentVariant : ""}`.trim()} className="w-full h-full object-contain" />
                </div>
                <p className="text-xs font-bold tracking-widest mb-1" style={{ color: C.brandText }}>
                  {p.brand}
                </p>
                <h2 className="text-lg font-black mb-1">{p.name}</h2>
                <p className="text-xs mb-4 leading-relaxed flex-1" style={{ color: "#9FB3A8" }}>
                  {p.spec}
                </p>
                <div className="mb-1">
                  <span className="text-2xl font-black">{p.price} ₪</span>
                  {p.marketPrice > p.price && (
                    <span className="text-xs mr-2 line-through" style={{ color: "#7E948A" }}>
                      {p.marketPrice} ₪
                    </span>
                  )}
                </div>
                {discountPct > 0 && (
                  <p className="text-xs font-bold mb-1" style={{ color: C.brandText }}>
                    {discountPct}% הנחה למזמינים באתר
                  </p>
                )}
                {currentSku && (
                  <p className="text-xs mb-3" style={{ color: "#7E948A" }}>
                    מק&quot;ט: {currentSku}
                  </p>
                )}
                {!currentSku && <div className="mb-3" />}

                {isChecked && (
                  <div className="mt-auto">
                    <p className="text-xs mb-2" style={{ color: "#9FB3A8" }}>{p.variantLabel}</p>
                    <div className="flex flex-wrap gap-1.5 justify-center">
                      {p.variants.map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setVariantBySlug((s) => ({ ...s, [p.slug]: v }))}
                          className="rounded-md px-2 py-1 text-xs border transition"
                          style={
                            (variantBySlug[p.slug] || p.variants[0]) === v
                              ? { background: C.brand, borderColor: C.brand, color: "#fff", fontWeight: 700 }
                              : { background: C.dark, borderColor: C.greenMid, color: "#D8E2DC" }
                          }
                        >
                          {v}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {selectedSlugs.length > 0 && (
        <div
          className="sticky bottom-0 z-40 border-t px-6 py-4"
          style={{ background: C.green, borderColor: C.greenMid }}
        >
          <div className="max-w-4xl mx-auto flex items-center justify-between gap-4 flex-wrap">
            <p style={{ color: "#D8E2DC" }}>
              {selectedProducts.map((p) => p.name).join(" + ")}
              <br />
              <span className="text-sm" style={{ color: "#9FB3A8" }}>
                {subtotal} ₪
                {shipping === 0 ? " · משלוח חינם" : ` · משלוח ${shipping} ₪`}
              </span>
            </p>
            <button
              onClick={() => setPanelOpen(true)}
              className="rounded-xl px-6 py-3 font-black transition hover:opacity-90"
              style={{ background: C.brand, color: "#fff" }}
            >
              המשך להזמנה — {total} ₪
            </button>
          </div>
        </div>
      )}

      <section className="px-6 py-8 text-center">
        <div
          className="max-w-2xl mx-auto rounded-xl p-4 text-xs leading-relaxed space-y-1"
          style={{ background: C.green, border: `1px solid ${C.greenMid}`, color: "#9FB3A8" }}
        >
          <p>האחריות על המוצרים והאחריות על המשלוח הן באחריות פאן רייד.</p>
          <p>
            החלפות והחזרות בתיאום מראש מול מחסני החברה — לתיאום: 0509446696.
          </p>
          <p>
            מענה טלפוני להחלפות/החזרות ולבירורי משלוח: ימים א&apos;–ה&apos; 08:00–16:00. בימי שישי
            ושבת אין מענה.
          </p>
          <p>
            רוצים לבטל הזמנה?{" "}
            <a href="/shop/cancel" className="underline font-bold" style={{ color: C.brandText }}>
              מילוי טופס ביטול
            </a>
          </p>
        </div>
      </section>

      {panelOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4"
          style={{ background: "rgba(0,0,0,0.6)" }}
          onClick={() => setPanelOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="פרטי הזמנה"
            className="w-full max-w-md rounded-2xl p-6 space-y-4 border"
            style={{ background: C.green, borderColor: `${C.brand}55` }}
            onClick={(e) => e.stopPropagation()}
          >
            {status === "done" ? (
              <div className="text-center space-y-4 py-6">
                <div className="text-5xl">✅</div>
                <h2 className="text-2xl font-black">מעביר אותך לתשלום…</h2>
                <p style={{ color: "#D8E2DC" }}>
                  {selectedProducts.map((p) => p.name).join(" + ")}
                  <br />
                  סה״כ לתשלום: <b style={{ color: C.offWhite }}>{total} ₪</b>
                  <br />
                  <span style={{ color: "#9FB3A8", fontSize: 13 }}>
                    אם לא הועברת אוטומטית, <a href={payLink} style={{ color: C.brandText }}>לחץ כאן לתשלום</a>.
                  </span>
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-black">פרטי הזמנה</h2>
                  <button onClick={() => setPanelOpen(false)} aria-label="סגירה" className="text-xl opacity-70">✕</button>
                </div>

                <div
                  className="rounded-lg p-3 text-sm space-y-1"
                  style={{ background: C.dark, border: `1px solid ${C.greenMid}` }}
                >
                  {selectedProducts.map((p) => (
                    <div key={p.slug} className="flex justify-between" style={{ color: "#D8E2DC" }}>
                      <span>{p.name} ({variantBySlug[p.slug] || p.variants[0]})</span>
                      <span>{p.price} ₪</span>
                    </div>
                  ))}
                  <div className="flex justify-between" style={{ color: "#D8E2DC" }}>
                    <span>משלוח</span>
                    <span>{shipping === 0 ? "חינם" : `${shipping} ₪`}</span>
                  </div>
                  <div
                    className="flex justify-between font-bold pt-1 mt-1"
                    style={{ borderTop: `1px solid ${C.greenMid}`, color: C.offWhite }}
                  >
                    <span>סה״כ</span>
                    <span>{total} ₪</span>
                  </div>
                  {shipping > 0 && (
                    <p className="text-xs pt-1" style={{ color: "#7E948A" }}>
                      משלוח חינם בהזמנה מעל {FREE_SHIPPING_THRESHOLD} ₪
                    </p>
                  )}
                </div>

                <label className="block">
                  <span className="block text-sm font-bold mb-1">שם מלא *</span>
                  <input
                    className={input}
                    style={inputStyle}
                    value={form.customer_name}
                    onChange={(e) => set("customer_name", e.target.value)}
                  />
                </label>
                <label className="block">
                  <span className="block text-sm font-bold mb-1">טלפון *</span>
                  <input
                    className={input}
                    style={inputStyle}
                    inputMode="tel"
                    value={form.customer_phone}
                    onChange={(e) => set("customer_phone", e.target.value)}
                  />
                </label>
                <label className="block">
                  <span className="block text-sm font-bold mb-1">אימייל * (לאישור ההזמנה)</span>
                  <input
                    className={input}
                    style={inputStyle}
                    type="email"
                    required
                    value={form.customer_email}
                    onChange={(e) => set("customer_email", e.target.value)}
                  />
                </label>
                <label className="flex items-start gap-2 text-sm cursor-pointer" style={{ color: "#D8E2DC" }}>
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={form.marketing_optin}
                    onChange={(e) => set("marketing_optin", e.target.checked)}
                  />
                  <span>אשמח לקבל מבצעים והמלצות של טבע בייק במייל</span>
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="block text-sm font-bold mb-1">עיר *</span>
                    <input
                      className={input}
                      style={inputStyle}
                      value={form.delivery_city}
                      onChange={(e) => set("delivery_city", e.target.value)}
                    />
                  </label>
                  <label className="block">
                    <span className="block text-sm font-bold mb-1">כתובת (רחוב ומספר) *</span>
                    <input
                      className={input}
                      style={inputStyle}
                      value={form.delivery_street}
                      onChange={(e) => set("delivery_street", e.target.value)}
                    />
                  </label>
                </div>

                <p className="text-xs leading-relaxed" style={{ color: "#7E948A" }}>
                  לחיצה על "מעבר לתשלום" תעביר אותך לעמוד תשלום מאובטח. החלפות והחזרות בתיאום מראש
                  מול מחסני החברה — 0509446696.
                </p>

                <label className="flex items-start gap-2 text-sm cursor-pointer" style={{ color: "#D8E2DC" }}>
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={form.termsAccepted}
                    onChange={(e) => set("termsAccepted", e.target.checked)}
                  />
                  <span>
                    קראתי ואני מאשר/ת את{" "}
                    <a
                      href="/shop/terms"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline"
                      style={{ color: C.brandText }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      תקנון האתר
                    </a>
                  </span>
                </label>

                {!payLink && (
                  <p className="text-sm text-center" style={{ color: "#FF8FA3" }}>
                    הצירוף הזה עדיין לא זמין להזמנה באתר. נסו שילוב אחר, או כתבו לנו בוואטסאפ
                    ונסדר את זה ידנית.
                  </p>
                )}

                <PrivacyNotice
                  purpose="להזמנה, למשלוח ולקשר איתכם"
                  missing="לשלוח את ההזמנה"
                  payment="arbox"
                  also={[
                    'פאן רייד, שמספקת את המוצרים, מקבלת שם, טלפון וכתובת כדי לשלוח את ההזמנה.',
                  ]}
                  style={{ color: '#D8E2DC', borderColor: '#3B5A47' }}
                />

                <button
                  onClick={submit}
                  disabled={status === "sending" || !payLink || !form.termsAccepted}
                  className="w-full rounded-xl py-3 font-black transition disabled:opacity-50 hover:opacity-90"
                  style={{ background: C.brand, color: "#fff" }}
                >
                  {status === "sending" ? "שולח..." : `מעבר לתשלום — ${total} ₪`}
                </button>

                {status === "error" && (
                  <p className="text-sm text-center" style={{ color: "#FF8FA3" }}>
                    משהו השתבש. נסה שוב או כתוב לנו בוואטסאפ.
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      )}
      </>
      )}
    </main>
  );
}
