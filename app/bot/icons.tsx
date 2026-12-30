// The four tiles of the home screen, drawn in one style and in the site's pink.
// The tricks icon is a BMX on purpose: small wheels, a low frame and high bars.
// The cyclist emoji of the phones reads as a road rider, so none is used here.
const base = { width: 46, height: 38, viewBox: '0 0 46 38', fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const

export const SignUpIcon = () => (
  <svg {...base}><rect x="11" y="6" width="21" height="28" rx="3" /><path d="M17 6V3.5h9V6M16 14h11M16 20h7M37 13l3 3-11 11-4 1 1-4z" fill="none" /></svg>
)
export const BmxIcon = () => (
  <svg {...base} width={56} height={43} viewBox="0 0 52 40">
    <g transform="translate(8.5 7) rotate(-20) scale(.86)" strokeWidth={2.3}>
      <circle cx="9" cy="26" r="7" /><circle cx="34" cy="26" r="7" />
      {/* low frame, seat almost on it */}
      <path d="M9 26 17 18.5 28.5 15 19.5 26ZM17 18.5 19.5 26M17 18.5 16.4 16.4M13.4 16.6 19 15.2" />
      {/* fork, and high bars with a cross bar */}
      <path d="M34 26 28.5 15 27.4 11.6 25.6 3H22.4M26.6 7.4 23.4 7.6" />
      <circle cx="19.5" cy="26" r="1.5" fill="currentColor" />
    </g>
    {/* the kicker it just left */}
    <path d="M2 38.5C9 38.5 13 36.5 15.5 32.5V38.5H50" strokeWidth={2} />
  </svg>
)
export const CupIcon = () => (
  <svg {...base}><path d="M15 5h16v10a8 8 0 0 1-16 0zM15 8H9c0 6 3 8 6.5 8M31 8h6c0 6-3 8-6.5 8M23 23v6M16 33h14M19 33c0-3 2-4 4-4s4 1 4 4" /></svg>
)
export const GameIcon = () => (
  <svg {...base}><path d="M14 10h18c6 0 9 8 9 15 0 6-6 6-9 1l-2-3H16l-2 3c-3 5-9 5-9-1 0-7 3-15 9-15zM15 14v6M12 17h6" /><circle cx="29" cy="15.5" r="1.1" fill="currentColor" /><circle cx="33" cy="19" r="1.1" fill="currentColor" /></svg>
)
