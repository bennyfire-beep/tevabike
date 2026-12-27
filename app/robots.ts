import type { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/site-public'

// Open to every crawler, AI ones included (GPTBot, OAI-SearchBot, ClaudeBot,
// PerplexityBot, Google-Extended...): being quoted by assistants is the point.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/api/', '/auth', '/login', '/student', '/pay/'] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  }
}
