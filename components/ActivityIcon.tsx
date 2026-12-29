import type { ActivityIconName } from '@/lib/calendar-events'

// The icons of the activities: one family of white line drawings on the club's
// purple-to-pink tile. Decoration only: the activity's name always stands beside it.

const DRAWINGS: Record<ActivityIconName, React.ReactNode> = {
  burger: (
    <>
      <path d="M8 20c0-7 7-11 16-11s16 4 16 11z" />
      <path d="M18 14.5h.01M25 13h.01M31 15.5h.01" />
      <path d="M6 25.5c3 0 3 2.5 6 2.5s3-2.5 6-2.5 3 2.5 6 2.5 3-2.5 6-2.5 3 2.5 6 2.5 3-2.5 6-2.5" />
      <path d="M8 33h32v1.5a5 5 0 0 1-5 5H13a5 5 0 0 1-5-5z" />
    </>
  ),
  course: (
    <>
      <path d="M24 10 4 19.5 24 29l20-9.5z" />
      <path d="M12 24v9c0 3 5.5 6 12 6s12-3 12-6v-9" />
      <path d="M44 19.5V31" />
    </>
  ),
  tent: (
    <>
      <path d="M22 15 5 40h38L26 15" />
      <path d="m20 12 4 6 4-6" />
      <path d="m24 26-7 14h14z" />
      <path d="M41 14a5.5 5.5 0 1 1-6-7.5 4.5 4.5 0 0 0 6 7.5z" />
      <path d="M9 11h.01M14 18h.01" />
    </>
  ),
  desert: (
    <>
      <circle cx="34" cy="13" r="5" />
      <path d="M34 3v1.5M44 13h-1.5M41 6l-1 1M27 6l1 1" />
      <path d="M15 34V14a3 3 0 0 1 6 0v18" />
      <path d="M15 27h-2a4 4 0 0 1-4-4v-3M21 24h2a4 4 0 0 0 4-4" />
      <path d="M4 38c7-6 13-6 20-2s13 3 20-2" />
      <path d="M12 43c6-2 12-2 24 0" />
    </>
  ),
  alps: (
    <>
      <path d="M3 39 18 13l9 15.5" />
      <path d="m22 39 11-17 12 17z" />
      <path d="M3 39h19" />
      <path d="m12.5 22.5 3.5 2.5 2.5-3 4 2.5" />
      <path d="M18 13V6l6 2.5-6 2.5" />
    </>
  ),
  vip: (
    <>
      <path d="M3 40 17 20l8 11.5" />
      <path d="m21 40 11-15 13 15z" />
      <path d="M3 40h18" />
      <path d="m33 5 2.3 4.7 5.2.8-3.8 3.6.9 5.2-4.6-2.5-4.6 2.5.9-5.2-3.8-3.6 5.2-.8z" />
    </>
  ),
  van: (
    <>
      <path d="M5 35V16a3 3 0 0 1 3-3h22l9 10 4 2v10h-4M31 35H18M10 35H5" />
      <circle cx="14" cy="35" r="4" />
      <circle cx="35" cy="35" r="4" />
      <path d="M30 13v10h9M5 23h25M18 13v10" />
    </>
  ),
  trophy: (
    <>
      <path d="M15 8h18v11a9 9 0 0 1-18 0z" />
      <path d="M15 12H8v2a7 7 0 0 0 7.5 7M33 12h7v2a7 7 0 0 1-7.5 7" />
      <path d="M24 28v7M16 40h16M19 40c0-3 2-5 5-5s5 2 5 5" />
    </>
  ),
  bike: (
    <>
      <circle cx="11" cy="31" r="8" />
      <circle cx="37" cy="31" r="8" />
      <path d="M11 31l7-14h14l-9 14zM18 17l5 14M32 17l5 14M15 13h6M32 17l-2-6h6" />
    </>
  ),
}

export default function ActivityIcon({ name, size = 72 }: { name: ActivityIconName; size?: number }) {
  return (
    <span
      aria-hidden="true"
      style={{
        width: size, height: size, borderRadius: size * 0.28, flex: 'none',
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        background: 'linear-gradient(135deg, #7B2CBF 0%, #D4288A 100%)',
        boxShadow: '0 8px 20px rgba(123,44,191,0.28), inset 0 1px 0 rgba(255,255,255,0.28)',
      }}
    >
      <svg viewBox="0 0 48 48" width={size * 0.62} height={size * 0.62} fill="none" stroke="#fff" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
        {DRAWINGS[name]}
      </svg>
    </span>
  )
}
