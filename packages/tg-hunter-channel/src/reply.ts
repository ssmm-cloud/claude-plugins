import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

export interface ToolResult {
  [key: string]: unknown;
  content: { type: 'text'; text: string }[];
  isError?: true;
}

export interface ToolCaller {
  callTool(req: { name: string; arguments: Record<string, unknown> }): Promise<{ content?: unknown; isError?: unknown }>;
}

export type ClientFactory = (url: URL, headers: Record<string, string>) => Promise<ToolCaller>;

export interface ReplyArgs {
  chat_id: string;
  text: string;
  reply_to?: number;
}

export type Replier = (args: ReplyArgs) => Promise<ToolResult>;

/** Клиент удалённого MCP tg-hunter (files-mcp `/tg-hunter/mcp`) поверх Streamable HTTP. */
export const sdkClientFactory: ClientFactory = async (url, headers) => {
  const client = new Client({ name: 'tg-hunter-channel', version: '0.1.0' });
  await client.connect(new StreamableHTTPClientTransport(url, { requestInit: { headers } }));
  return { callTool: async (req) => (await client.callTool(req)) as { content?: unknown; isError?: unknown } };
};

/**
 * `reply` канала = удалённый `tg_send_message`. Клиент поднимается при первом ответе и переиспользуется;
 * после ошибки создаётся заново. Ключ не попадает в текст ошибки.
 */
export function createReplier(opts: { baseUrl: string; apiKey: string; clientFactory?: ClientFactory }): Replier {
  const factory = opts.clientFactory ?? sdkClientFactory;
  const url = new URL(`${opts.baseUrl.replace(/\/+$/, '')}/tg-hunter/mcp`);
  let client: Promise<ToolCaller> | undefined;

  return async ({ chat_id, text, reply_to }) => {
    try {
      client ??= factory(url, { Authorization: `Bearer ${opts.apiKey}` });
      const caller = await client;
      const args: Record<string, unknown> = { entityLike: chat_id, message: text };
      if (reply_to !== undefined) args.replyTo = reply_to;
      const result = await caller.callTool({ name: 'tg_send_message', arguments: args });
      return normalize(result);
    } catch (error) {
      client = undefined;
      const message = error instanceof Error ? error.message : String(error);
      return { content: [{ type: 'text', text: redact(`Не удалось отправить: ${message}`, opts.apiKey) }], isError: true };
    }
  };
}

function normalize(result: { content?: unknown; isError?: unknown }): ToolResult {
  const items = Array.isArray(result.content) ? result.content : [];
  const content = items.map((item: unknown) => {
    const it = item as { type?: unknown; text?: unknown };
    return { type: 'text' as const, text: it.type === 'text' && typeof it.text === 'string' ? it.text : JSON.stringify(item) };
  });
  if (content.length === 0) content.push({ type: 'text', text: result.isError ? 'Ошибка отправки' : 'Отправлено' });
  return result.isError ? { content, isError: true } : { content };
}

function redact(text: string, secret: string): string {
  return secret ? text.split(secret).join('***') : text;
}
