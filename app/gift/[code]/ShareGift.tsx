'use client'
import { useState } from 'react'

export default function ShareGift() {
  const [copied, setCopied] = useState(false)
  async function share() {
    const url = window.location.origin + window.location.pathname
    if (navigator.share) {
      try { await navigator.share({ text: 'יש לך מתנה מטבע בייק 🎁', url }) } catch { /* closed the share sheet */ }
      return
    }
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('העתיקו את הקישור:', url)
    }
  }
  return (
    <button onClick={share} className="w-full rounded-xl px-6 py-4 font-bold border" style={{ borderColor: '#38574A', color: '#F5F2EE' }}>
      {copied ? 'הקישור הועתק' : 'שליחת הכרטיס במתנה'}
    </button>
  )
}
