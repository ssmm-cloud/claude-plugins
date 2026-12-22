import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createReplier, type ToolCaller } from '../src/reply.ts';

function fakeFactory(impl: ToolCaller['callTool']) {
  const seen: { url?: string; headers?: Record<string, string>; calls: unknown[]; created: number } = {
    calls: [],
    created: 0,
  };
  const factory = async (url: URL, headers: Record<string, string>): Promise<ToolCaller> => {
    seen.created++;
    seen.url = url.href;
    seen.headers = headers;
    return {
      callTool: async (req) => {
        seen.calls.push(req);
        return impl(req);
      },
    };
  };
  return { factory, seen };
}

describe('createReplier', () => {
  it('маппит chat_id/text/reply_to в tg_send_message', async () => {
    const { factory, seen } = fakeFactory(async () => ({ content: [{ type: 'text', text: '{"id":1}' }] }));
    const reply = createReplier({ baseUrl: 'https://mcp.test/', apiKey: 'k-1', clientFactory: factory });

    const r = await reply({ chat_id: '-1007', text: 'ок', reply_to: 42 });

    assert.equal(r.isError, undefined);
    assert.equal(seen.url, 'https://mcp.test/tg-hunter/mcp');
    assert.equal(seen.headers?.Authorization, 'Bearer k-1');
    assert.deepEqual(seen.calls, [
      { name: 'tg_send_message', arguments: { entityLike: '-1007', message: 'ок', replyTo: 42 } },
    ]);
  });

  it('без reply_to ключ replyTo не передаётся', async () => {
    const { factory, seen } = fakeFactory(async () => ({ content: [] }));
    await createReplier({ baseUrl: 'https://mcp.test', apiKey: 'k', clientFactory: factory })({
      chat_id: '5',
      text: 'hi',
    });
    assert.deepEqual(seen.calls[0], { name: 'tg_send_message', arguments: { entityLike: '5', message: 'hi' } });
  });

  it('ошибка tg_send_message пробрасывается как isError', async () => {
    const { factory } = fakeFactory(async () => ({
      content: [{ type: 'text', text: 'CHAT_WRITE_FORBIDDEN' }],
      isError: true,
    }));
    const r = await createReplier({ baseUrl: 'https://mcp.test', apiKey: 'k', clientFactory: factory })({
      chat_id: '5',
      text: 'hi',
    });
    assert.equal(r.isError, true);
    assert.equal(r.content[0].text, 'CHAT_WRITE_FORBIDDEN');
  });

  it('исключение транспорта → isError', async () => {
    const { factory } = fakeFactory(async () => {
      throw new Error('fetch failed');
    });
    const r = await createReplier({ baseUrl: 'https://mcp.test', apiKey: 'k', clientFactory: factory })({
      chat_id: '5',
      text: 'hi',
    });
    assert.equal(r.isError, true);
    assert.match(r.content[0].text, /fetch failed/);
  });

  it('после исключения клиент пересоздаётся, при успехе — переиспользуется', async () => {
    let n = 0;
    const { factory, seen } = fakeFactory(async () => {
      n++;
      if (n === 1) throw new Error('down');
      return { content: [] };
    });
    const reply = createReplier({ baseUrl: 'https://mcp.test', apiKey: 'k', clientFactory: factory });
    await reply({ chat_id: '5', text: 'a' });
    await reply({ chat_id: '5', text: 'b' });
    await reply({ chat_id: '5', text: 'c' });
    assert.equal(seen.created, 2);
  });

  it('ключ не попадает в текст ошибки', async () => {
    const { factory } = fakeFactory(async () => {
      throw new Error('401 for Bearer secret-key');
    });
    const r = await createReplier({ baseUrl: 'https://mcp.test', apiKey: 'secret-key', clientFactory: factory })({
      chat_id: '5',
      text: 'hi',
    });
    assert.doesNotMatch(r.content[0].text, /secret-key/);
  });
});
