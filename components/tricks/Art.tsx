// ציורים: רוכב, גלגל (חיים), נוף ואייקונים. הכול SVG, בלי תמונות של ילדים.
import type { TrickId } from '@/lib/tricks/model'

const POSE: Record<TrickId | 'ride', { rot: number; px: number; dy: number; lean: number }> = {
  ride: { rot: 0, px: 40, dy: 0, lean: 0 },
  trackstand: { rot: 0, px: 40, dy: 0, lean: 6 },
  wheelie: { rot: -32, px: 40, dy: 0, lean: 0 },
  manual: { rot: -20, px: 40, dy: 0, lean: 16 },
  bunnyhop: { rot: -7, px: 86, dy: 24, lean: 0 },
  endo: { rot: 28, px: 132, dy: 0, lean: 0 },
}

export function RiderG({ pose = 'ride', ink, accent }: { pose?: TrickId | 'ride'; ink: string; accent: string }) {
  const { rot, px, dy, lean: l } = POSE[pose]
  return (
    <g transform={`translate(0 ${-dy}) rotate(${rot} ${px} 136)`} fill="none" strokeLinecap="round" strokeLinejoin="round">
      <g stroke={ink} strokeWidth="5"><circle cx="40" cy="110" r="25" /><circle cx="132" cy="110" r="25" /></g>
      <path stroke={accent} strokeWidth="5" d="M40 110 78 110 113 70 68 80 78 110M68 80 40 110M112 62 132 110M112 62 104 58" />
      <g stroke={ink}>
        <path strokeWidth="4" d="M66 104 90 116" />
        <path strokeWidth="10" d={`M90 112 ${94 - l} 84 ${60 - l} 56`} />
        <path strokeWidth="15" d={`M${62 - l} 53 ${90 - l} 30`} />
        <path strokeWidth="8" d={`M${91 - l} 31 ${110 - l / 2} 44 106 57`} />
      </g>
      <circle cx={105 - l} cy="13" r="11" fill={ink} />
      <path d={`M${93 - l} 11a12 12 0 0 1 24-2l9 3-9 2z`} fill={accent} />
    </g>
  )
}

export function TrickIcon({ trick, size = 48, ink = 'currentColor', accent = 'var(--pk)' }: { trick: TrickId | 'ride'; size?: number; ink?: string; accent?: string }) {
  return <svg width={size} height={size} viewBox="-22 -34 216 184" aria-hidden="true"><RiderG pose={trick} ink={ink} accent={accent} /></svg>
}

export function Lives({ n, size = 26 }: { n: number; size?: number }) {
  const show = Math.max(3, Math.min(5, n))
  return (
    <span className="tg-lives" role="img" aria-label={`${n} חיים`}>
      {Array.from({ length: show }, (_, i) => (
        <svg key={i} width={size} height={size} viewBox="0 0 30 30" className={i < n ? 'on' : ''} fill="none" stroke="currentColor" aria-hidden="true">
          <circle cx="15" cy="15" r="12" strokeWidth="4" /><path strokeWidth="1.6" d="M15 4v22M4 15h22M7 7l16 16M23 7 7 23" />
        </svg>
      ))}
      {n > 5 && <b>+{n - 5}</b>}
    </span>
  )
}

const ICONS = {
  home: 'M4 11 12 4l8 7v9h-5v-6H9v6H4z',
  camera: 'M4 8h4l2-3h4l2 3h4v11H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  game: 'M7 8h10a4 4 0 0 1 4 4v2a4 4 0 0 1-7 2h-4a4 4 0 0 1-7-2v-2a4 4 0 0 1 4-4zM8 10v4M6 12h4M16 12h.01',
  board: 'M4 20V11h5v9M9 20V5h6v15M15 20v-6h5v6M3 20h18',
  bot: 'M5 8h14v10H5zM12 8V4M9 12.5v1M15 12.5v1M2.5 12v3M21.5 12v3',
  mic: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v4',
  send: 'M20 12H5M11 6l-6 6 6 6',
  stop: 'M7 7h10v10H7z',
} as const
export type IconName = keyof typeof ICONS
export function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[name]} /></svg>
}

const pine = (x: number, y: number, h: number) =>
  `M${x} ${y - h}l${h * .24} ${h * .42}h${-h * .1}l${h * .18} ${h * .4}h${-h * .64}l${h * .18} ${-h * .4}h${-h * .1}zM${x - h * .035} ${y - h * .2}h${h * .07}V${y}h${-h * .07}z`
const forest = (y: number, h: number, n: number, off: number) =>
  Array.from({ length: n }, (_, i) => pine(off + i * (440 / n) + ((i * 37) % 19), y + ((i * 23) % 13), h * (.75 + ((i * 31) % 10) / 22))).join('')

/** נוף הגליל לסגנון "שביל". */
export function Hills({ children, height = 560, bottom }: { children?: React.ReactNode; height?: number; bottom?: boolean }) {
  return (
    <svg className="tg-hills" viewBox={`0 0 390 ${height}`} preserveAspectRatio={bottom ? 'xMidYMax slice' : 'xMidYMin slice'} aria-hidden="true">
      <defs><linearGradient id="tgsky" x2="0" y2="1"><stop stopColor="#17382a" /><stop offset=".55" stopColor="#2c5a40" /><stop offset="1" stopColor="#12271c" /></linearGradient></defs>
      <rect width="390" height={height} fill="url(#tgsky)" />
      <circle cx="66" cy="72" r="26" fill="#f5f2ee" opacity=".92" />
      <path fill="#24503a" d={`M0 160Q80 80 170 132T390 86V${height}H0z`} />
      <path fill="#1d4531" d={forest(222, 74, 10, -6)} />
      <path fill="#1a3f2c" d={`M0 214Q130 176 230 210T390 192V${height}H0z`} />
      <path fill="#143323" d={forest(322, 112, 5, -26)} />
      <path fill="#11291d" d={`M0 316Q180 286 390 326V${height}H0z`} />
      {children}
    </svg>
  )
}
