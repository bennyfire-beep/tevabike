import type { MetadataRoute } from 'next'
import { pageUrl, publicPages } from '@/lib/site-public'

export const revalidate = 3600

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return (await publicPages()).map((p) => ({
    url: pageUrl(p.path),
    ...(p.changed ? { lastModified: new Date(p.changed) } : {}),
  }))
}
