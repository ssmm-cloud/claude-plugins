import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { ConnState, SseEvent, UpdatesClientOptions } from '../src/sse.ts';
import { buildServer, INSTRUCTIONS } from '../src/server.ts';

interface Notice {
  method: string;
  params?: { content?: string; meta?: Record<string, string> };
}

async function connect(opts: { apiKey: string; replier?: Parameters<typeof buildServer>[0]['replier'] }) {
  const started: UpdatesClientOptions[] = [];
  let stopped = 0;
  const app = buildServer({
    apiKey: opts.apiKey,
    baseUrl: 'https://mcp.test',
    startClient: (o) => {
      started.push(o);
      return { stop: () => stopped++ };
    },
    replier: opts.replier,
  });
  const [clientT, serverT] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '0' });
  const notices: Notice[] = [];
  client.fallbackNotificationHandler = async (n) => {
    notices.push(n as Notice);
  };
  await app.server.connect(serverT);
  await client.connect(clientT);
  app.start();
  const tick = () => new Promise((r) => setTimeout(r, 10));
  return {
    app,
    client,
    notices,
    started,
    stoppedCount: () => stopped,
    tick,
    emit: (e: SseEvent) => started[0].onEvent(e),
    state: (s: ConnState) => started[0].onState(s),
  };
}

const payload = {
  chatId: '5',
  chatTitle: 'Иван',
  chatType: 'private',
  fromId: '5',
  fromName: 'Иван',
  messageId: 42,
  text: 'привет',
  hasMedia: false,
  date: 1,
};

describe('server', () => {
  it('объявляет claude/channel и не объявляет claude/channel/permission', async () => {
    const t = await connect({ apiKey: 'k' });
    const caps = t.client.getServerCapabilities();
    assert.deepEqual(caps?.experimental?.['claude/channel'], {});
    assert.equal(caps?.experimental?.['claude/channel/permission'], undefined);
    assert.ok(caps?.tools);
    assert.equal(t.client.getInstructions(), INSTRUCTIONS);
  });

  it('без api_key — одно уведомление и нет подключения', async () => {
    const t = await connect({ apiKey: '' });
    await t.tick();
    assert.equal(t.started.length, 0);
    assert.equal(t.notices.length, 1);
    assert.equal(t.notices[0].method, 'notifications/claude/channel');
    assert.match(t.notices[0].params?.content ?? '', /api_key/);
  });

  it('событие message → notifications/claude/channel', async () => {
    const t = await connect({ apiKey: 'k' });
    t.emit({ event: 'message', data: JSON.stringify(payload) });
    await t.tick();
    assert.equal(t.notices.length, 1);
    assert.equal(t.notices[0].method, 'notifications/claude/channel');
    assert.equal(t.notices[0].params?.content, 'привет');
    assert.equal(t.notices[0].params?.meta?.chat_id, '5');
  });

  it('catchup [] и ping не дают уведомлений, status no_session — даёт', async () => {
    const t = await connect({ apiKey: 'k' });
    t.emit({ event: 'catchup', data: '{"chats":[]}' });
    t.emit({ event: 'ping', data: '{}' });
    t.emit({ event: 'status', data: '{"state":"connected"}' });
    t.emit({ event: 'status', data: '{"state":"no_session"}' });
    await t.tick();
    assert.equal(t.notices.length, 1);
    assert.match(t.notices[0].params?.content ?? '', /не авторизован/);
  });

  it('повторный no_session после переподключения не дублируется, после connected — снова сообщается', async () => {
    const t = await connect({ apiKey: 'k' });
    t.emit({ event: 'status', data: '{"state":"no_session"}' });
    t.state('reconnecting');
    t.emit({ event: 'status', data: '{"state":"no_session"}' });
    await t.tick();
    assert.equal(t.notices.length, 1);
    t.emit({ event: 'status', data: '{"state":"connected"}' });
    t.emit({ event: 'status', data: '{"state":"no_session"}' });
    await t.tick();
    assert.equal(t.notices.length, 2);
  });

  it('битый JSON в событии не роняет сервер', async () => {
    const t = await connect({ apiKey: 'k' });
    t.emit({ event: 'message', data: '{oops' });
    t.emit({ event: 'message', data: JSON.stringify(payload) });
    await t.tick();
    assert.equal(t.notices.length, 1);
  });

  it('unauthorized от клиента → уведомление про ключ', async () => {
    const t = await connect({ apiKey: 'k' });
    t.state('unauthorized');
    await t.tick();
    assert.match(t.notices[0].params?.content ?? '', /недействителен/);
  });

  it('инструмент reply вызывает replier, неверные аргументы → isError', async () => {
    const calls: unknown[] = [];
    const t = await connect({
      apiKey: 'k',
      replier: async (args) => {
        calls.push(args);
        return { content: [{ type: 'text', text: 'ok' }] };
      },
    });
    const tools = await t.client.listTools();
    assert.deepEqual(
      tools.tools.map((x) => x.name),
      ['reply'],
    );
    const ok = await t.client.callTool({ name: 'reply', arguments: { chat_id: '5', text: 'hi', reply_to: 3 } });
    assert.equal(ok.isError, undefined);
    assert.deepEqual(calls, [{ chat_id: '5', text: 'hi', reply_to: 3 }]);

    const bad = await t.client.callTool({ name: 'reply', arguments: { chat_id: '5', text: '' } });
    assert.equal(bad.isError, true);
    assert.equal(calls.length, 1);
  });

  it('поток стартует сам после initialized, повторный start() не открывает второй', async () => {
    const started: UpdatesClientOptions[] = [];
    const app = buildServer({
      apiKey: 'k',
      baseUrl: 'https://mcp.test',
      startClient: (o) => {
        started.push(o);
        return { stop: () => {} };
      },
    });
    const [clientT, serverT] = InMemoryTransport.createLinkedPair();
    await app.server.connect(serverT);
    assert.equal(started.length, 0, 'до рукопожатия поток не открывается');
    await new Client({ name: 'test', version: '0' }).connect(clientT);
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(started.length, 1);
    app.start();
    assert.equal(started.length, 1);
  });

  it('stop() останавливает клиента потока', async () => {
    const t = await connect({ apiKey: 'k' });
    t.app.stop();
    assert.equal(t.stoppedCount(), 1);
  });
});
