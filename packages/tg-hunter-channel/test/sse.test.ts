import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { type ConnState, createSseParser, type SseEvent, startUpdatesClient } from '../src/sse.ts';

const enc = new TextEncoder();

function parseAll(chunks: Uint8Array[]): SseEvent[] {
  const out: SseEvent[] = [];
  const feed = createSseParser((e) => out.push(e));
  for (const c of chunks) feed(c);
  return out;
}

describe('createSseParser', () => {
  it('одно событие с event и data', () => {
    assert.deepEqual(parseAll([enc.encode('event: status\ndata: {"state":"connected"}\n\n')]), [
      { event: 'status', data: '{"state":"connected"}' },
    ]);
  });

  it('многострочный data', () => {
    assert.deepEqual(parseAll([enc.encode('data: a\ndata: b\n\n')]), [{ event: 'message', data: 'a\nb' }]);
  });

  it('комментарий-пинг игнорируется', () => {
    assert.deepEqual(parseAll([enc.encode(': ping\n\nevent: ping\ndata: {}\n\n')]), [{ event: 'ping', data: '{}' }]);
  });

  it('CRLF тоже разделитель строк', () => {
    assert.deepEqual(parseAll([enc.encode('event: x\r\ndata: 1\r\n\r\n')]), [{ event: 'x', data: '1' }]);
  });

  it('событие, разрезанное посреди кириллицы', () => {
    const bytes = enc.encode('event: message\ndata: {"text":"привет"}\n\n');
    // режем внутри двухбайтового символа «р»
    const cut = bytes.indexOf(0xd1) + 1;
    const out = parseAll([bytes.slice(0, 5), bytes.slice(5, cut), bytes.slice(cut)]);
    assert.deepEqual(out, [{ event: 'message', data: '{"text":"привет"}' }]);
  });
});

/** fetch, который отдаёт по очереди заготовленные ответы; поток живёт, пока его не закроют. */
function fakeFetch(responses: Array<() => Response>) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const impl = (async (url: string | URL, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    const next = responses.shift();
    if (!next) {
      // больше ответов нет: висим до abort
      return await new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
      });
    }
    return next();
  }) as typeof fetch;
  return { impl, calls };
}

const streamOf = (text: string) =>
  new Response(
    new ReadableStream({
      start(c) {
        c.enqueue(enc.encode(text));
        c.close();
      },
    }),
    { status: 200, headers: { 'content-type': 'text/event-stream' } },
  );

const fail = () => new Response('oops', { status: 502 });

function runClient(responses: Array<() => Response>, stopAfterSleeps: number) {
  const { impl, calls } = fakeFetch(responses);
  const delays: number[] = [];
  const states: ConnState[] = [];
  const events: SseEvent[] = [];
  let client: { stop(): void } | undefined;
  const done = new Promise<void>((resolve) => {
    client = startUpdatesClient({
      baseUrl: 'https://mcp.test/',
      apiKey: 'k-1',
      fetchImpl: impl,
      onEvent: (e) => events.push(e),
      onState: (s) => {
        states.push(s);
        if (s === 'unauthorized' || s === 'stopped') resolve();
      },
      sleep: async (ms) => {
        delays.push(ms);
        if (delays.length >= stopAfterSleeps) {
          client?.stop();
          resolve();
        }
      },
    });
  });
  return { done, delays, states, events, calls };
}

describe('startUpdatesClient', () => {
  it('ходит на /tg-hunter/updates с Bearer и Accept', async () => {
    const r = runClient([fail], 1);
    await r.done;
    assert.equal(r.calls[0].url, 'https://mcp.test/tg-hunter/updates');
    const h = new Headers(r.calls[0].init.headers);
    assert.equal(h.get('authorization'), 'Bearer k-1');
    assert.equal(h.get('accept'), 'text/event-stream');
  });

  it('задержки 1000,2000,4000…60000,60000', async () => {
    const r = runClient(Array.from({ length: 10 }, () => fail), 9);
    await r.done;
    assert.deepEqual(r.delays, [1000, 2000, 4000, 8000, 16000, 32000, 60000, 60000, 60000]);
  });

  it('после status connected задержка снова 1000', async () => {
    const r = runClient(
      [fail, fail, () => streamOf('event: status\ndata: {"state":"connected"}\n\n'), fail],
      4,
    );
    await r.done;
    assert.deepEqual(r.delays, [1000, 2000, 1000, 2000]);
    assert.deepEqual(r.events, [{ event: 'status', data: '{"state":"connected"}' }]);
  });

  it('401 → onState(unauthorized) и fetch больше не зовётся', async () => {
    const r = runClient([() => new Response('{}', { status: 401 }), fail], 5);
    await r.done;
    await new Promise((res) => setTimeout(res, 10));
    assert.equal(r.calls.length, 1);
    assert.equal(r.states.at(-1), 'unauthorized');
    assert.deepEqual(r.delays, []);
  });

  it('повторные обрывы не шлют дубли уведомлений', async () => {
    const r = runClient([fail, fail, fail, fail], 4);
    await r.done;
    assert.equal(r.states.filter((s) => s === 'reconnecting').length, 1);
    for (let i = 1; i < r.states.length; i++) assert.notEqual(r.states[i], r.states[i - 1]);
  });

  it('stop() абортит текущий fetch', async () => {
    const { impl, calls } = fakeFetch([]);
    const states: ConnState[] = [];
    const client = startUpdatesClient({
      baseUrl: 'https://mcp.test',
      apiKey: 'k',
      fetchImpl: impl,
      onEvent: () => {},
      onState: (s) => states.push(s),
      sleep: async () => {},
    });
    await new Promise((res) => setTimeout(res, 5));
    client.stop();
    await new Promise((res) => setTimeout(res, 5));
    assert.equal(calls[0].init.signal?.aborted, true);
    assert.equal(states.at(-1), 'stopped');
    assert.equal(calls.length, 1);
  });
});
