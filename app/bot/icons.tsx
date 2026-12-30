// The four tiles of the home screen, drawn in one style and in the site's pink.
// The tricks icon is a BMX on purpose: small wheels, a low frame and high bars.
// The cyclist emoji of the phones reads as a road rider.
const base = { width: 46, height: 38, viewBox: '0 0 46 38', fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const

export const SignUpIcon = () => (
  <svg {...base}><rect x="11" y="6" width="21" height="28" rx="3" /><path d="M17 6V3.5h9V6M16 14h11M16 20h7M37 13l3 3-11 11-4 1 1-4z" fill="none" /></svg>
)
export const BmxIcon = () => (
  <svg {...base} viewBox="0 0 46 38">
    <circle cx="10" cy="27" r="7.6" /><circle cx="36" cy="27" r="7.6" />
    {/* frame: low and compact */}
    <path d="M10 27 17.5 17 30.5 15.5 21.5 27.5H10M17.5 17l4 10.5" />
    {/* seat, almost on the frame */}
    <path d="M17.5 17 16.6 14M13.4 13.6l6.6-1" />
    {/* fork, stem and high bars with a cross bar */}
    <path d="M36 27 30.5 15.5 29.6 12.4M29.6 12.4 27.4 3.4H23.6M28.4 8 32 6.6" />
    {/* crank and pegs */}
    <circle cx="21.5" cy="27.5" r="2.1" fill="currentColor" /><path d="M21.5 27.5 25 31M23.4 31.4h3.4" />
    <circle cx="10" cy="27" r="1.3" fill="currentColor" /><circle cx="36" cy="27" r="1.3" fill="currentColor" />
  </svg>
)
export const CupIcon = () => (
  <svg {...base}><path d="M15 5h16v10a8 8 0 0 1-16 0zM15 8H9c0 6 3 8 6.5 8M31 8h6c0 6-3 8-6.5 8M23 23v6M16 33h14M19 33c0-3 2-4 4-4s4 1 4 4" /></svg>
)
export const GameIcon = () => (
  <svg {...base}><path d="M14 10h18c6 0 9 8 9 15 0 6-6 6-9 1l-2-3H16l-2 3c-3 5-9 5-9-1 0-7 3-15 9-15zM15 14v6M12 17h6" /><circle cx="29" cy="15.5" r="1.1" fill="currentColor" /><circle cx="33" cy="19" r="1.1" fill="currentColor" /></svg>
)
