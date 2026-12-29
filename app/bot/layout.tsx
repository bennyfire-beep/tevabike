import type { Viewport } from 'next'

export const viewport: Viewport = {
  themeColor: '#2e1065',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
}

export default function BotLayout({ children }: { children: React.ReactNode }) {
  return children
}
