import { NextRequest } from 'next/server'
import { PUBLIC_TOOLS, callPublicTool } from '@/lib/mcp-public'
import { HELP_CONTACT } from '@/lib/register-bot'
import { SITE_NAME, SITE_URL } from '@/lib/site-public'
import { clientIp } from '@/lib/throttle'

// ============================================================
// נתיב: app/api/mcp/route.ts
// "דלת" לעוזרי AI (Claude, ChatGPT ואחרים): חיפוש מה יש בטבע בייק,
// רישום לחוג וקנייה בחנות (ביגוד ואביזרים). הכלים עצמם ב-lib/mcp-public.ts.
// העוזר מקבל קישור, ורק האדם משלם באשראי בעמוד המאובטח.
//
// A stateless MCP server over Streamable HTTP, JSON answers only, for the
// handshake versions below. A client that starts with the newer handshake-free
// version gets a plain 400, which that spec defines as "fall back to
// initialize". Public and without sign-in: search returns only what the site
// shows everyone, and nothing here reads registrations back.
// ============================================================

export const dynamic = 'force-dynamic'
export const maxDuration = 30

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26']
const text = (t: string, isError = false) => ({ content: [{ type: 'text', text: t }], isError })

const reply = (id: unknown, body: { result: unknown } | { error: { code: number; message: string } }) =>
  Response.json({ jsonrpc: '2.0', id: id ?? null, ...body }, { headers: { 'Cache-Control': 'no-store' } })

export async function POST(req: NextRequest) {
  const version = req.headers.get('mcp-protocol-version')
  if (version && !VERSIONS.includes(version)) return new Response(null, { status: 400 })

  const msg = await req.json().catch(() => undefined)
  if (msg === undefined) return reply(null, { error: { code: -32700, message: 'Parse error' } })
  if (!msg || typeof msg !== 'object' || Array.isArray(msg) || msg.jsonrpc !== '2.0')
    return reply(null, { error: { code: -32600, message: 'Invalid Request' } })
  // Notifications and responses carry nothing to answer.
  if (msg.id === undefined || typeof msg.method !== 'string') return new Response(null, { status: 202 })

  switch (msg.method) {
    case 'initialize': {
      const asked = msg.params?.protocolVersion
      return reply(msg.id, { result: {
        protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0],
        capabilities: { tools: {} },
        serverInfo: { name: 'teva-bike', title: SITE_NAME, version: '1.0.0', websiteUrl: SITE_URL },
        instructions: 'Teva Bike, a mountain bike club in northern Israel. Search first, then register or order from the shop only with the person\'s explicit approval. Payment is always made by the person.',
      } })
    }
    case 'ping': return reply(msg.id, { result: {} })
    case 'tools/list': return reply(msg.id, { result: { tools: PUBLIC_TOOLS } })
    case 'tools/call': {
      const args = msg.params?.arguments && typeof msg.params.arguments === 'object' ? msg.params.arguments : {}
      try {
        const result = await callPublicTool(msg.params?.name, args, clientIp(req))
        if (result) return reply(msg.id, { result })
      } catch (e) {
        console.error('[mcp] tool failed:', (e as Error).message)
        return reply(msg.id, { result: text(`Something went wrong. Contact: ${HELP_CONTACT}`, true) })
      }
      return reply(msg.id, { error: { code: -32602, message: 'Unknown tool' } })
    }
    default: return reply(msg.id, { error: { code: -32601, message: 'Method not found' } })
  }
}

// No server-to-client stream.
export const GET = () => new Response(null, { status: 405, headers: { Allow: 'POST' } })
