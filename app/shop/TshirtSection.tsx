// app/shop/TshirtSection.tsx — טאב "ביגוד" בעמוד /shop: חולצות ומכנסיים של
// טבע בייק. מוצר עם preorder_active נמכר בהזמנה מוקדמת; כל מוצר אחר נמכר
// מהמלאי לפי מידה (/api/tshirt-stock), ומידה שאזלה לא ניתנת להזמנה. אחרי
// שליחת ההזמנה הלקוח עובר לתשלום אחד באשראי (iCredit) על כל ההזמנה. שונה מהאביזרים (PRODUCTS ב-page.tsx): המוצרים
// נשלפים מטבלת tshirt_products ב-Supabase, לא hardcoded — כי המחיר/מצב
// ההזמנה-המוקדמת/המלאי צריכים להיות ניתנים לעריכה מפאנל הניהול בלי
// דיפלוי. גם — בניגוד לאביזרים — אין כאן ספק, ואפשר לשלב כמה חולצות בכמה
// מידות (למשל למשפחה), אז זו עגלה עם כמה שורות במקום
// בחירה בודדת. (מגיני IXS Carve נוסו כאן זמנית תחת category='accessories'
// אבל הועברו בסוף למערך ה-PRODUCTS הקבוע ב-page.tsx, כי הם דורשים בפועל
// משלוח + הזמנה מספק דרך זרימת shop_orders — לא את המנגנון הזה.)
"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { HIDDEN_TSHIRT_SLUGS } from "@/lib/tshirt-hidden";

const C = {
  brand: "#D4288A",
  brandHover: "#B51E77",
  dark: "#0C1814",
  green: "#152A1E",
  greenMid: "#1F3D2A",
  offWhite: "#F5F2EE",
};

type Product = {
  slug: string;
  name: string;
  description: string | null;
  image_urls: string[];
  sizes: string[];
  requires_back_name: boolean;
  preorder_price: number;
  regular_price: number;
  preorder_active: boolean;
  preorder_deadline_label: string | null;
};

type CartLine = {
  key: string;
  product_slug: string;
  product_name: string;
  size: string;
  back_name: string | null;
  quantity: number;
  unit_price: number;
};

// slug → מידה → כמה אפשר להזמין. מוצר שלא מופיע עוד לא קיבל מלאי.
type Stock = Record<string, Record<string, number>>;
type Status = "idle" | "sending" | "redirecting" | "error";

const LOW_STOCK = 3;
// PREVIEW ONLY: used where the browser cannot reach the database
const ALL = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "XXXL"];
const DEMO: Product[] = [
  { slug: "long_plain", name: "חולצה ארוכה", description: "עיצוב טבע בייק · שרוול ארוך", image_urls: ["/tshirt-long.jpg.jpg"], sizes: ALL, requires_back_name: false, preorder_price: 180, regular_price: 220, preorder_active: true, preorder_deadline_label: "20.10.2026" },
  { slug: "short", name: "חולצה קצרה", description: "עיצוב טבע בייק · שרוול קצר", image_urls: ["/tshirt-short.jpg.jpg"], sizes: ALL, requires_back_name: false, preorder_price: 150, regular_price: 180, preorder_active: true, preorder_deadline_label: "20.10.2026" },
  { slug: "long_tvb_gradient", name: "חולצה ארוכה — עיצוב TvB", description: "עיצוב טבע בייק · שרוול ארוך · לוגו TvB בגרדיאנט ורוד-לבן", image_urls: [], sizes: ALL, requires_back_name: false, preorder_price: 180, regular_price: 220, preorder_active: true, preorder_deadline_label: "20.10.2026" },
  { slug: "pants_tvb", name: "מכנסיים ארוכים — טבע בייק", description: "עיצוב טבע בייק · מכנסיים ארוכים", image_urls: ["/pants-front.png"], sizes: ["S", "M", "L", "XL", "XXL"], requires_back_name: false, preorder_price: 430, regular_price: 460, preorder_active: true, preorder_deadline_label: "20.10.2026" },
];

export default function TshirtSection() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  // מתג נפרד מ-preorder_active של כל מוצר: זה כיבוי/הדלקה של כל המדור,
  // לשימוש כשהעיצוב הסופי של החולצות עוד לא מוכן — הטאב נשאר גלוי, אבל
  // מוצג הודעת "בקרוב" במקום המוצרים/העגלה. נשלט מפאנל הניהול.
  const [shopActive, setShopActive] = useState(true);
  const [comingSoonMessage, setComingSoonMessage] = useState("");
  const [sizeBySlug, setSizeBySlug] = useState<Record<string, string>>({});
  // אינדקס התמונה המוצגת כרגע בגלריה של כל מוצר (חזית/גב/צד וכו').
  const [imageIndexBySlug, setImageIndexBySlug] = useState<Record<string, number>>({});
  const [backNameBySlug, setBackNameBySlug] = useState<Record<string, string>>({});
  const [cart, setCart] = useState<CartLine[]>([]);
  const [panelOpen, setPanelOpen] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const [stock, setStock] = useState<Stock | null>(null);
  const [stockFailed, setStockFailed] = useState(false);
  const [form, setForm] = useState({ customer_name: "", customer_phone: "", customer_email: "" });
  // איסוף עצמי חינם מהמועדון, או משלוח עד הבית בתוספת shipping_price (פעם אחת להזמנה)
  const [fulfillment, setFulfillment] = useState<"pickup" | "delivery">("pickup");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [shippingPrice, setShippingPrice] = useState(25);
  // קוד הפניה (שגריר, למשל YINON) — בלי הנחה, רק לדעת מי הביא את ההזמנה.
  // ממולא אוטומטית מקישור ?ref=YINON.
  const [referralCode, setReferralCode] = useState(() => {
    // הטאב הזה מרונדר רק בדפדפן (אחרי בחירת טאב), אז window זמין
    if (typeof window === "undefined") return "";
    return (new URLSearchParams(window.location.search).get("ref") ?? "").toUpperCase();
  });
  const [errorMsg, setErrorMsg] = useState("");
  // מבצע כובע: X ההזמנות הראשונות ששולמו מעל סכום מסוים (בלי משלוח)
  const [hatPromo, setHatPromo] = useState<{ active: boolean; minTotal: number; limit: number; remaining: number } | null>(
    null
  );

  useEffect(() => {
    fetch("/api/tshirt-promo")
      .then((r) => r.json())
      .then((d) => d?.active && setHatPromo(d))
      .catch(() => {});
  }, []);

  const loadStock = useCallback(
    () =>
      fetch("/api/tshirt-stock")
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then((d) => {
          setStock(d.stock ?? {});
          setStockFailed(false);
        })
        .catch(() => setStockFailed(true)),
    []
  );
  useEffect(() => {
    loadStock();
  }, [loadStock]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      supabase
        .from("tshirt_products")
        .select(
          "slug, name, description, image_urls, sizes, requires_back_name, preorder_price, regular_price, preorder_active, preorder_deadline_label"
        )
        .eq("category", "clothing")
        .not("slug", "in", `(${HIDDEN_TSHIRT_SLUGS.join(",")})`)
        .order("display_order", { ascending: true }),
      supabase.from("tshirt_shop_settings").select("is_active, coming_soon_message, shipping_price").eq("id", true).maybeSingle(),
    ]).then(([productsRes, settingsRes]) => {
      if (cancelled) return;
      setProducts(((productsRes.data?.length ? productsRes.data : DEMO) as Product[]).map((p) => (p.slug.startsWith("pants") ? p : { ...p, preorder_active: false }))); // PREVIEW ONLY
      setShopActive(settingsRes.data?.is_active ?? true);
      setComingSoonMessage(settingsRes.data?.coming_soon_message ?? "");
      if (settingsRes.data?.shipping_price != null) setShippingPrice(Number(settingsRes.data.shipping_price));
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // כמה עוד אפשר להוסיף לסל. הזמנה מוקדמת לא מוגבלת במלאי.
  function leftFor(slug: string, size: string): number {
    if (products.find((p) => p.slug === slug)?.preorder_active) return Infinity;
    const inCart = cart.filter((l) => l.product_slug === slug && l.size === size).reduce((n, l) => n + l.quantity, 0);
    return (stock?.[slug]?.[size] ?? 0) - inCart;
  }

  function addToCart(p: Product) {
    const size = sizeBySlug[p.slug];
    if (!size) {
      alert("נא לבחור מידה");
      return;
    }
    if (leftFor(p.slug, size) < 1) {
      alert("אין עוד יחידות במידה הזו");
      return;
    }
    const backName = p.requires_back_name ? (backNameBySlug[p.slug] || "").trim() : "";
    if (p.requires_back_name && !backName) {
      alert("נא להזין שם באנגלית לגב החולצה");
      return;
    }
    const unit_price = p.preorder_active ? p.preorder_price : p.regular_price;
    const key = `${p.slug}__${size}__${backName}`;
    setCart((c) => {
      const existing = c.find((l) => l.key === key);
      if (existing) {
        return c.map((l) => (l.key === key ? { ...l, quantity: l.quantity + 1 } : l));
      }
      return [
        ...c,
        {
          key,
          product_slug: p.slug,
          product_name: p.name,
          size,
          back_name: backName || null,
          quantity: 1,
          unit_price,
        },
      ];
    });
    if (p.requires_back_name) setBackNameBySlug((s) => ({ ...s, [p.slug]: "" }));
  }

  function updateQty(key: string, delta: number) {
    setCart((c) =>
      c.map((l) => (l.key === key ? { ...l, quantity: l.quantity + delta } : l)).filter((l) => l.quantity > 0)
    );
  }

  function removeLine(key: string) {
    setCart((c) => c.filter((l) => l.key !== key));
  }

  const itemsTotal = cart.reduce((sum, l) => sum + l.unit_price * l.quantity, 0);
  const shippingFee = fulfillment === "delivery" ? shippingPrice : 0;
  const total = itemsTotal + shippingFee;

  function set<K extends keyof typeof form>(k: K, v: (typeof form)[K]) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function submit() {
    if (cart.length === 0) return;
    if (!form.customer_name.trim() || !form.customer_phone.trim()) {
      alert("נא למלא שם וטלפון");
      return;
    }
    if (!form.customer_email.trim()) {
      alert("נא למלא אימייל לקבלת אישור ההזמנה");
      return;
    }
    if (fulfillment === "delivery" && !deliveryAddress.trim()) {
      alert("נא למלא כתובת למשלוח");
      return;
    }
    setErrorMsg("");
    setStatus("sending");
    try {
      const res = await fetch("/api/tshirt-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lines: cart.map((l) => ({
            product_slug: l.product_slug,
            size: l.size,
            back_name: l.back_name,
            quantity: l.quantity,
          })),
          customer_name: form.customer_name,
          customer_phone: form.customer_phone,
          customer_email: form.customer_email,
          fulfillment,
          delivery_address: fulfillment === "delivery" ? deliveryAddress : null,
          referral_code: referralCode.trim() || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.payUrl) {
        setStatus("redirecting");
        window.location.assign(data.payUrl);
        return;
      }
      if (data?.error === "out_of_stock") {
        const short = (data.short ?? []) as { product_slug: string; size: string; available: number }[];
        setErrorMsg(
          "מישהו הקדים אתכם. " +
            short
              .map((x) => {
                const name = products.find((p) => p.slug === x.product_slug)?.name ?? "";
                return `${name} ${x.size}: ${x.available > 0 ? `נשארו ${x.available}` : "אזל"}`;
              })
              .join(", ") +
            ". עדכנו את הסל ושלחו שוב."
        );
        loadStock();
      } else {
        setErrorMsg(
          data?.error === "bad_referral"
            ? "קוד ההפניה לא מוכר — בדקו את הקוד או השאירו את השדה ריק."
            : ""
        );
      }
      setStatus("error");
    } catch {
      setStatus("error");
    }
  }

  const input = "w-full rounded-lg p-3 outline-none border transition placeholder:opacity-60";
  const inputStyle = { background: C.dark, borderColor: C.greenMid, color: C.offWhite };

  if (loading) {
    return (
      <div className="px-6 py-16 text-center" style={{ color: "#9FB3A8" }}>
        טוען...
      </div>
    );
  }

  if (!shopActive) {
    return (
      <div className="px-6 py-16 text-center max-w-md mx-auto">
        <div className="text-4xl mb-3">👕</div>
        <p className="text-lg font-bold mb-1">בקרוב</p>
        <p style={{ color: "#9FB3A8" }}>{comingSoonMessage || "המדור עוד לא פעיל."}</p>
      </div>
    );
  }

  if (products.length === 0) {
    return (
      <div className="px-6 py-16 text-center" style={{ color: "#9FB3A8" }}>
        מדור הביגוד עדיין לא זמין.
      </div>
    );
  }

  const anyPreorder = products.some((p) => p.preorder_active);
  const anyStock = products.some((p) => !p.preorder_active);
  const cartHasPreorder = cart.some((l) => products.find((p) => p.slug === l.product_slug)?.preorder_active);

  return (
    <>
      <p className="text-center text-sm font-bold mb-4 px-6" style={{ color: "#e8c547" }}>גרסת תצוגה: המלאי כאן הוא דוגמה בלבד, והזמנות לא נשלחות</p>
      <section className="px-6 pb-5">
        <div className="max-w-2xl mx-auto text-center space-y-2">
          <h2 className="text-2xl sm:text-3xl font-black">
            הקולקציה של טבע בייק <span style={{ color: C.brand }}>יוצאת לדרך!</span>
          </h2>
          <p className="leading-relaxed" style={{ color: "#D8E2DC" }}>
            חולצות ומכנסיים שעוצבו במיוחד לרוכבים שלנו — נוחים ברכיבה, איכותיים ונראים מעולה גם כשיורדים מהאופניים.
          </p>
          <p className="leading-relaxed" style={{ color: "#D8E2DC" }}>
            {anyStock
              ? "בוחרים מידה, משלמים באשראי באתר ורוכבים עם הקולקציה החדשה."
              : "הזמינו עכשיו במחיר מיוחד להזמנה מוקדמת, ותהיו בין הראשונים לרכוב עם הקולקציה החדשה."}
          </p>
        </div>
      </section>

      <section className="px-6 pb-4">
        <div
          className="max-w-4xl mx-auto rounded-2xl p-4 border text-center text-sm leading-relaxed"
          style={{ background: C.green, borderColor: `${C.brand}55`, color: "#D8E2DC" }}
        >
          <p className="font-black text-base mb-2" style={{ color: C.brand }}>
            {anyStock ? "איך מזמינים" : "הזמנה מוקדמת עד ה-20 באוקטובר"}
          </p>
          <ul className="space-y-1">
            <li>💳 תשלום מאובטח באשראי. ההזמנה נחשבת רק לאחר תשלום מלא</li>
            {anyPreorder && (
              <li>📦 {anyStock ? "פריטים בהזמנה מוקדמת: " : ""}אספקה תוך 70 יום מה-20 באוקטובר, ונשלח לכם מייל כשיגיעו</li>
            )}
            <li>🏠 איסוף עצמי מהמועדון ללא עלות, או משלוח עד הבית ב-{shippingPrice} ₪</li>
            {hatPromo && (
              <li>
                🧢 {hatPromo.limit} ההזמנות הראשונות מעל {hatPromo.minTotal} ₪ (לא כולל משלוח) ששולמו — מקבלות כובע
                טבע בייק במתנה! נשארו {hatPromo.remaining}
              </li>
            )}
          </ul>
        </div>
      </section>

      <section className="px-6 pb-8">
        <div className="max-w-4xl mx-auto grid sm:grid-cols-3 gap-5">
          {products.map((p) => {
            const activePrice = p.preorder_active ? p.preorder_price : p.regular_price;
            const showStrike = p.preorder_active && p.preorder_price !== p.regular_price;
            const size = sizeBySlug[p.slug] ?? "";
            const sizeStock = stock?.[p.slug];
            const fromStock = !p.preorder_active;
            const soldOut = fromStock && !!sizeStock && !p.sizes.some((sz) => (sizeStock[sz] ?? 0) > 0);
            const left = size ? leftFor(p.slug, size) : 0;
            // "אין מלאי" רק כשבאמת יודעים; לפני שהמלאי נטען או אם הטעינה נכשלה אומרים את זה
            const unavailable = !fromStock
              ? null
              : stock === null
                ? stockFailed ? "לא הצלחנו לבדוק מה יש במלאי. רעננו את הדף." : "בודקים מה יש במלאי..."
                : !sizeStock ? "בקרוב במלאי" : soldOut ? "אזל מהמלאי" : null;
            const images = p.image_urls || [];
            const imageIndex = images.length ? (imageIndexBySlug[p.slug] ?? 0) % images.length : 0;
            const currentImage = images[imageIndex];
            function showImage(delta: number) {
              setImageIndexBySlug((s) => {
                const cur = s[p.slug] ?? 0;
                const next = (cur + delta + images.length) % images.length;
                return { ...s, [p.slug]: next };
              });
            }
            return (
              <div
                key={p.slug}
                className="rounded-2xl p-5 border flex flex-col text-center"
                style={{ background: C.green, borderColor: C.greenMid }}
              >
                <div
                  className="mb-4 mx-auto rounded-xl overflow-hidden flex items-center justify-center relative"
                  style={{ width: "100%", aspectRatio: "1 / 1", background: C.dark }}
                >
                  {currentImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={currentImage} alt={p.name} className="w-full h-full object-contain" />
                  ) : (
                    <span style={{ color: "#7E948A", fontSize: 13 }}>תמונה בקרוב</span>
                  )}
                  {images.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() => showImage(-1)}
                        aria-label="התמונה הקודמת"
                        className="absolute top-1/2 -translate-y-1/2 rounded-full w-7 h-7 flex items-center justify-center"
                        style={{ right: 6, background: "rgba(0,0,0,0.5)", color: "#fff" }}
                      >
                        ›
                      </button>
                      <button
                        type="button"
                        onClick={() => showImage(1)}
                        aria-label="התמונה הבאה"
                        className="absolute top-1/2 -translate-y-1/2 rounded-full w-7 h-7 flex items-center justify-center"
                        style={{ left: 6, background: "rgba(0,0,0,0.5)", color: "#fff" }}
                      >
                        ‹
                      </button>
                      <div className="absolute bottom-2 left-0 right-0 flex justify-center gap-1.5">
                        {images.map((_, i) => (
                          <button
                            key={i}
                            type="button"
                            aria-label={`תמונה ${i + 1}`}
                            onClick={() => setImageIndexBySlug((s) => ({ ...s, [p.slug]: i }))}
                            className="rounded-full"
                            style={{
                              width: 6,
                              height: 6,
                              background: i === imageIndex ? C.brand : "rgba(255,255,255,0.4)",
                            }}
                          />
                        ))}
                      </div>
                    </>
                  )}
                </div>
                <h3 className="text-lg font-black mb-1">{p.name}</h3>
                {p.description && (
                  <p className="text-xs mb-3 leading-relaxed" style={{ color: "#9FB3A8" }}>
                    {p.description}
                  </p>
                )}
                <div className="mb-1">
                  <span className="text-2xl font-black">{activePrice} ₪</span>
                  {showStrike && (
                    <span className="text-xs mr-2 line-through" style={{ color: "#7E948A" }}>
                      {p.regular_price} ₪
                    </span>
                  )}
                </div>
                <div className="mb-3">
                  {p.preorder_active && (
                    <p className="text-xs font-bold" style={{ color: C.brand }}>
                      מחיר הזמנה מוקדמת
                      {p.preorder_deadline_label ? ` — בתוקף עד ${p.preorder_deadline_label}` : ""}
                    </p>
                  )}
                </div>

                <div className="mt-auto space-y-2">
                  {unavailable ? (
                    <p className="rounded-lg py-2 text-sm font-bold" style={{ background: C.dark, color: "#9FB3A8" }}>
                      {unavailable}
                    </p>
                  ) : (
                    <>
                      <div className="grid grid-cols-4 gap-1.5" role="group" aria-label={`מידה: ${p.name}`}>
                        {p.sizes.map((sz) => {
                          const out = fromStock && (sizeStock?.[sz] ?? 0) < 1;
                          return (
                            <button
                              key={sz}
                              type="button"
                              disabled={out}
                              aria-pressed={size === sz}
                              aria-label={out ? `${sz}, אזל` : sz}
                              onClick={() => setSizeBySlug((s) => ({ ...s, [p.slug]: sz }))}
                              className="rounded-lg py-2 text-sm font-bold border disabled:cursor-not-allowed"
                              style={{
                                background: size === sz ? C.brand : C.dark,
                                borderColor: size === sz ? C.brand : C.greenMid,
                                color: out ? "#6B7F75" : C.offWhite,
                                textDecoration: out ? "line-through" : "none",
                              }}
                            >
                              {sz}
                            </button>
                          );
                        })}
                      </div>
                      {fromStock && (
                        <p className="text-xs font-bold" style={{ color: "#9FB3A8", minHeight: 16 }}>
                          {size && left < 1
                            ? "כל מה שנשאר במידה הזו כבר בסל"
                            : size && left <= LOW_STOCK
                              ? left === 1 ? "נשארה אחרונה במידה הזו" : `נשארו ${left} במידה הזו`
                              : ""}
                        </p>
                      )}
                    </>
                  )}
                  {p.requires_back_name && (
                    <input
                      className="w-full rounded-lg p-2 text-sm border placeholder:opacity-60"
                      style={inputStyle}
                      placeholder="שם באנגלית לגב *"
                      value={backNameBySlug[p.slug] || ""}
                      onChange={(e) => setBackNameBySlug((s) => ({ ...s, [p.slug]: e.target.value }))}
                    />
                  )}
                  <button
                    onClick={() => addToCart(p)}
                    disabled={!!unavailable || (!!size && left < 1)}
                    className="w-full rounded-lg py-2 font-bold text-sm transition hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
                    style={{ background: C.brand, color: "#fff" }}
                  >
                    {size || unavailable ? "הוסף לסל" : "בחרו מידה והוסיפו לסל"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {cart.length > 0 && (
        <div
          className="sticky bottom-0 z-40 border-t px-6 py-4"
          style={{ background: C.green, borderColor: C.greenMid }}
        >
          <div className="max-w-4xl mx-auto flex items-center justify-between gap-4 flex-wrap">
            <p style={{ color: "#D8E2DC" }}>
              {cart.length} {cart.length === 1 ? "פריט" : "פריטים"} בסל
              <br />
              <span className="text-sm" style={{ color: "#9FB3A8" }}>
                סה״כ: {total} ₪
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

      {panelOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4"
          style={{ background: "rgba(0,0,0,0.6)" }}
          onClick={() => status !== "sending" && setPanelOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl p-6 space-y-4 border max-h-[90vh] overflow-y-auto"
            style={{ background: C.green, borderColor: `${C.brand}55` }}
            onClick={(e) => e.stopPropagation()}
          >
            {status === "redirecting" ? (
              <div className="text-center space-y-4 py-8" role="status">
                <h2 className="text-2xl font-black">ההזמנה נשמרה</h2>
                <p style={{ color: "#D8E2DC" }}>
                  מעבירים אותך לתשלום מאובטח על <b style={{ color: C.offWhite }}>{total} ₪</b>
                </p>
                <p className="text-sm" style={{ color: "#9FB3A8" }}>
                  קישור לתשלום נשלח גם במייל. ההזמנה נחשבת רק לאחר תשלום מלא.
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-black">פרטי הזמנה</h2>
                  <button onClick={() => setPanelOpen(false)} className="text-xl opacity-70">
                    ✕
                  </button>
                </div>

                <div
                  className="rounded-lg p-3 text-sm space-y-2"
                  style={{ background: C.dark, border: `1px solid ${C.greenMid}` }}
                >
                  {cart.map((l) => (
                    <div key={l.key} className="flex items-center justify-between gap-2" style={{ color: "#D8E2DC" }}>
                      <div>
                        <div>
                          {l.product_name} ({l.size}){l.back_name ? ` — "${l.back_name}"` : ""}
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          <button
                            onClick={() => updateQty(l.key, -1)}
                            className="w-6 h-6 rounded"
                            style={{ background: C.greenMid }}
                          >
                            -
                          </button>
                          <span>{l.quantity}</span>
                          <button
                            onClick={() => updateQty(l.key, 1)}
                            disabled={leftFor(l.product_slug, l.size) < 1}
                            className="w-6 h-6 rounded disabled:opacity-30"
                            style={{ background: C.greenMid }}
                          >
                            +
                          </button>
                          <button
                            onClick={() => removeLine(l.key)}
                            className="text-xs underline mr-2"
                            style={{ color: "#FF8FA3" }}
                          >
                            הסר
                          </button>
                        </div>
                      </div>
                      <span>{l.unit_price * l.quantity} ₪</span>
                    </div>
                  ))}
                  {shippingFee > 0 && (
                    <div className="flex justify-between" style={{ color: "#D8E2DC" }}>
                      <span>משלוח עד הבית</span>
                      <span>{shippingFee} ₪</span>
                    </div>
                  )}
                  <div
                    className="flex justify-between font-bold pt-2 mt-1"
                    style={{ borderTop: `1px solid ${C.greenMid}`, color: C.offWhite }}
                  >
                    <span>סה״כ</span>
                    <span>{total} ₪</span>
                  </div>
                  {hatPromo &&
                    (itemsTotal >= hatPromo.minTotal ? (
                      <p className="text-xs pt-1" style={{ color: "#7ee787" }}>
                        🧢 ההזמנה זכאית לכובע במתנה — ל-{hatPromo.limit} הראשונים שמשלימים תשלום
                      </p>
                    ) : (
                      <p className="text-xs pt-1" style={{ color: "#9FB3A8" }}>
                        🧢 עוד {hatPromo.minTotal - itemsTotal} ₪ בביגוד וההזמנה זכאית לכובע במתנה
                      </p>
                    ))}
                </div>

                <input
                  className={input}
                  style={inputStyle}
                  placeholder="שם מלא *"
                  value={form.customer_name}
                  onChange={(e) => set("customer_name", e.target.value)}
                />
                <input
                  className={input}
                  style={inputStyle}
                  placeholder="טלפון *"
                  inputMode="tel"
                  value={form.customer_phone}
                  onChange={(e) => set("customer_phone", e.target.value)}
                />
                <input
                  className={input}
                  style={inputStyle}
                  placeholder="אימייל * — לקבלת אישור הזמנה"
                  type="email"
                  required
                  value={form.customer_email}
                  onChange={(e) => set("customer_email", e.target.value)}
                />

                <div className="space-y-2">
                  <p className="text-sm font-bold">איך לקבל את ההזמנה?</p>
                  {(
                    [
                      ["pickup", "איסוף עצמי מהמועדון", "ללא עלות"],
                      ["delivery", "משלוח עד הבית", `+${shippingPrice} ₪`],
                    ] as const
                  ).map(([value, label, price]) => (
                    <label
                      key={value}
                      className="flex items-center justify-between gap-3 rounded-lg p-3 border cursor-pointer"
                      style={{
                        background: C.dark,
                        borderColor: fulfillment === value ? C.brand : C.greenMid,
                      }}
                    >
                      <span className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="fulfillment"
                          checked={fulfillment === value}
                          onChange={() => setFulfillment(value)}
                          style={{ accentColor: C.brand }}
                        />
                        {label}
                      </span>
                      <span className="text-sm font-bold" style={{ color: value === "pickup" ? "#9FB3A8" : C.brand }}>
                        {price}
                      </span>
                    </label>
                  ))}
                  {fulfillment === "delivery" && (
                    <input
                      className={input}
                      style={inputStyle}
                      placeholder="כתובת מלאה למשלוח (רחוב, מספר, עיר) *"
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                    />
                  )}
                </div>

                <input
                  className={input}
                  style={{ ...inputStyle, direction: "ltr", textAlign: "right" }}
                  placeholder="קוד הטבה / מי הפנה אותך? (רשות)"
                  value={referralCode}
                  onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                  autoCapitalize="characters"
                />

                <p className="text-xs leading-relaxed" style={{ color: "#7E948A" }}>
                  לאחר השליחה עוברים לתשלום מאובטח באשראי, והחשבונית נשלחת למייל.{" "}
                  <b style={{ color: C.offWhite }}>ההזמנה נחשבת רק לאחר תשלום מלא</b>.
                  {cartHasPreorder && " פריטים בהזמנה מוקדמת: אספקה תוך 70 יום מה-20 באוקטובר, ונשלח מייל כשיגיעו."}
                </p>

                <button
                  onClick={submit}
                  disabled={status === "sending"}
                  className="w-full rounded-xl py-3 font-black transition disabled:opacity-50 hover:opacity-90"
                  style={{ background: C.brand, color: "#fff" }}
                >
                  {status === "sending" ? "שולח..." : `המשך לתשלום — ${total} ₪`}
                </button>

                {status === "error" && (
                  <p className="text-sm text-center" style={{ color: "#FF8FA3" }}>
                    {errorMsg || "משהו השתבש. נסה שוב או כתוב לנו בוואטסאפ."}
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
