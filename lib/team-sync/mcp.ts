// A stateless MCP server over Streamable HTTP, JSON answers only. For the
// coordinators' personal connections (app/api/team-sync/[key]). Separate on
// purpose from the public one, app/api/mcp.
import { NextRequest } from 'next/server'
import { SITE_NAME, SITE_URL } from '@/lib/site-public'

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26']

export const text = (t: string, isError = false) => ({ content: [{ type: 'text', text: t }], isError })

type Server = {
  name: string
  instructions: string
  tools: readonly object[]
  /** Resolves to null for a tool this server does not have. */
  call: (name: unknown, args: Record<string, unknown>) => Promise<ReturnType<typeof text> | null>
}

const reply = (id: unknown, body: { result: unknown } | { error: { code: number; message: string } }) =>
  Response.json({ jsonrpc: '2.0', id: id ?? null, ...body }, { headers: { 'Cache-Control': 'no-store' } })

export async function mcpHandler(req: NextRequest, server: Server) {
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
        serverInfo: { name: server.name, title: SITE_NAME, version: '1.0.0', websiteUrl: SITE_URL },
        instructions: server.instructions,
      } })
    }
    case 'ping': return reply(msg.id, { result: {} })
    case 'tools/list': return reply(msg.id, { result: { tools: server.tools } })
    case 'tools/call': {
      const args = msg.params?.arguments && typeof msg.params.arguments === 'object' ? msg.params.arguments : {}
      try {
        const result = await server.call(msg.params?.name, args)
        if (result) return reply(msg.id, { result })
      } catch (e) {
        console.error('[team-sync] tool failed:', (e as Error).message)
        return reply(msg.id, { result: text('הפעולה נכשלה. אפשר לנסות שוב, או לעבוד ישירות באזור הרכז באתר.', true) })
      }
      return reply(msg.id, { error: { code: -32602, message: 'Unknown tool' } })
    }
    default: return reply(msg.id, { error: { code: -32601, message: 'Method not found' } })
  }
}
