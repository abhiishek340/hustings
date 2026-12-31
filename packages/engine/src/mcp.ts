import { createInterface } from 'node:readline';
import type { Readable, Writable } from 'node:stream';
import { BRAND } from '@hustings/core';
import { AppError } from './errors.ts';
import type { Service } from './service.ts';

/**
 * A two-tool MCP server over stdio. Advisor subagents are given these tools and nothing else, so an
 * advisor cannot read files, run commands or browse. Protocol: https://modelcontextprotocol.io
 */
const TOOLS = [
  {
    name: 'brief',
    description:
      'Get the full instructions and the output schema for one council task. Call this first.',
    inputSchema: {
      type: 'object',
      properties: {
        session: { type: 'string' },
        task: { type: 'string' },
        part: {
          type: 'integer',
          minimum: 1,
          description: 'Long briefs come in parts. Leave out for the first one.',
        },
      },
      required: ['session', 'task'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'submit',
    description:
      'Submit the finished answer for a council task as a JSON object that matches the schema from `brief`. If it is rejected, fix the listed problems and submit again.',
    inputSchema: {
      type: 'object',
      properties: {
        session: { type: 'string' },
        task: { type: 'string' },
        output: {
          type: 'object',
          description: 'The answer, matching the schema',
          additionalProperties: true,
        },
      },
      required: ['session', 'task', 'output'],
      additionalProperties: false,
    },
  },
] as const;
/**
 * Claude Code saves tool results over 50,000 characters to a file, which an advisor has no tool to open.
 * https://code.claude.com/docs/en/mcp
 */
const PART_CHARS = 36_000;
export function splitBrief(full: string, size = PART_CHARS): string[] {
  const parts: string[] = [];
  let rest = full;
  while (rest.length > size) {
    // Break at a line end when there is one in the last quarter, so sentences stay whole.
    const nl = rest.lastIndexOf('\n', size);
    const at = nl > size * 0.75 ? nl + 1 : size;
    parts.push(rest.slice(0, at));
    rest = rest.slice(at);
  }
  return [...parts, rest];
}
const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];

interface Request {
  jsonrpc: '2.0';
  id?: number | string | null;
  method: string;
  params?: Record<string, unknown>;
}

export function mcpHandler(svc: Service, version: string) {
  const text = (t: string, isError = false) => ({ content: [{ type: 'text', text: t }], isError });

  async function call(name: unknown, args: Record<string, unknown>) {
    const { session, task } = args;
    if (typeof session !== 'string' || typeof task !== 'string')
      return text('Both "session" and "task" are required strings.', true);
    try {
      if (name === 'brief') {
        const state = svc.store.state(session);
        const t = state.tasks[task];
        if (!t) return text(`There is no task "${task}" in this session.`, true);
        if (t.status === 'done') return text('This task is already finished. Stop here.', true);
        if (t.status === 'pending') svc.claim(session, task, 'claude-code');
        const b = svc.brief(session, task, { canBrowse: t.spec.kind === 'research' });
        const full = `${b.system}\n\n${b.prompt}\n\n# Output schema (JSON Schema)\n${JSON.stringify(b.schema)}\n\nWhen finished, call the submit tool with session "${session}", task "${task}" and your answer as "output". Then reply with one short sentence. Do not repeat the answer in your reply.`;
        const parts = splitBrief(full);
        const n = args['part'] === undefined ? 1 : Number(args['part']);
        const body = parts[n - 1];
        if (body === undefined) return text(`This brief has ${parts.length} part(s).`, true);
        if (parts.length === 1) return text(body);
        return text(
          `[Part ${n} of ${parts.length}]\n${body}\n[${
            n < parts.length
              ? `The brief continues. Call brief again with part ${n + 1} before you answer.`
              : 'End of the brief.'
          }]`,
        );
      }
      if (name === 'submit') {
        // Subagent token counts are not exposed to tools, so usage stays unknown and is not guessed.
        const r = await svc.submit(session, task, args['output'], { provider: 'claude-code' });
        return r.ok
          ? text('Accepted. You are done.')
          : text(
              `Rejected:\n${r.problems.map((p) => `- ${p}`).join('\n')}\n${r.attemptsLeft > 0 ? 'Fix these and submit the full answer again.' : 'No attempts are left. Stop here.'}`,
              true,
            );
      }
      return text(`Unknown tool "${String(name)}".`, true);
    } catch (e) {
      return text(
        e instanceof AppError ? e.message : `Internal error: ${(e as Error).message}`,
        true,
      );
    }
  }

  return async (msg: Request): Promise<object | null> => {
    if (msg.id === undefined || msg.id === null) return null; // notification
    const ok = (result: unknown) => ({ jsonrpc: '2.0', id: msg.id, result });
    switch (msg.method) {
      case 'initialize': {
        const asked = msg.params?.['protocolVersion'];
        return ok({
          protocolVersion: VERSIONS.includes(asked as string) ? asked : VERSIONS[0],
          capabilities: { tools: {} },
          serverInfo: { name: BRAND.slug, version },
        });
      }
      case 'ping':
        return ok({});
      case 'tools/list':
        return ok({ tools: TOOLS });
      case 'tools/call':
        return ok(
          await call(
            msg.params?.['name'],
            (msg.params?.['arguments'] ?? {}) as Record<string, unknown>,
          ),
        );
      default:
        return {
          jsonrpc: '2.0',
          id: msg.id,
          error: { code: -32601, message: `Method not found: ${msg.method}` },
        };
    }
  };
}

export async function serveMcp(
  svc: Service,
  version: string,
  input: Readable = process.stdin,
  output: Writable = process.stdout,
): Promise<void> {
  const handle = mcpHandler(svc, version);
  const inflight = new Set<Promise<void>>();
  const send = (m: object) => output.write(`${JSON.stringify(m)}\n`);
  for await (const line of createInterface({ input })) {
    if (!line.trim()) continue;
    let msg: Request;
    try {
      msg = JSON.parse(line) as Request;
    } catch {
      send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
      continue;
    }
    const p = handle(msg).then((r) => void (r && send(r)));
    inflight.add(p);
    void p.finally(() => inflight.delete(p));
  }
  await Promise.allSettled(inflight);
}
