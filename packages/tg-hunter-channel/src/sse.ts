export interface SseEvent {
  event: string;
  data: string;
}

/**
 * Разбор text/event-stream по чанкам. Байты декодируются потоково, поэтому символ UTF-8, разрезанный
 * между чанками, собирается целиком. Поля — только `event` и `data`; комментарии (`:`) пропускаются.
 */
export function createSseParser(onEvent: (e: SseEvent) => void): (chunk: Uint8Array) => void {
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let event = '';
  let data: string[] = [];

  const handleLine = (line: string): void => {
    if (line === '') {
      if (data.length > 0) onEvent({ event: event || 'message', data: data.join('\n') });
      event = '';
      data = [];
      return;
    }
    if (line.startsWith(':')) return;
    const colon = line.indexOf(':');
    const field = colon < 0 ? line : line.slice(0, colon);
    let value = colon < 0 ? '' : line.slice(colon + 1);
    if (value.startsWith(' ')) value = value.slice(1);
    if (field === 'event') event = value;
    else if (field === 'data') data.push(value);
  };

  return (chunk) => {
    buffer += decoder.decode(chunk, { stream: true });
    for (;;) {
      const idx = buffer.search(/\r\n|\r|\n/);
      if (idx < 0) break;
      // `\r` в самом конце: следующий чанк может начаться с `\n` — ждём его.
      if (buffer[idx] === '\r' && idx === buffer.length - 1) break;
      const len = buffer.startsWith('\r\n', idx) ? 2 : 1;
      const line = buffer.slice(0, idx);
      buffer = buffer.slice(idx + len);
      handleLine(line);
    }
  };
}

export type ConnState = 'connecting' | 'connected' | 'reconnecting' | 'unauthorized' | 'stopped';

export interface UpdatesClientOptions {
  baseUrl: string;
  apiKey: string;
  onEvent: (e: SseEvent) => void;
  onState: (s: ConnState, detail?: string) => void;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

export const INITIAL_DELAY_MS = 1000;
export const MAX_DELAY_MS = 60_000;

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Держит поток `GET {baseUrl}/tg-hunter/updates`. Обрыв → переподключение с задержкой 1 с ×2 до 60 с;
 * `status: connected` сбрасывает задержку. 401/403 — ключ не подходит, ретраи прекращаются.
 * `onState` зовётся только при смене состояния, чтобы обрывы не сыпали одинаковыми уведомлениями.
 */
export function startUpdatesClient(opts: UpdatesClientOptions): { stop(): void } {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const sleep = opts.sleep ?? defaultSleep;
  const url = `${opts.baseUrl.replace(/\/+$/, '')}/tg-hunter/updates`;

  let stopped = false;
  let current: ConnState | undefined;
  let abort: AbortController | undefined;
  let delay = INITIAL_DELAY_MS;

  const setState = (s: ConnState, detail?: string): void => {
    if (s === current) return;
    current = s;
    opts.onState(s, detail);
  };

  const onEvent = (e: SseEvent): void => {
    if (e.event === 'status' && readState(e.data) === 'connected') {
      delay = INITIAL_DELAY_MS;
      setState('connected');
    }
    opts.onEvent(e);
  };

  const run = async (): Promise<void> => {
    setState('connecting');
    while (!stopped) {
      let detail: string | undefined;
      try {
        abort = new AbortController();
        const response = await fetchImpl(url, {
          headers: { Authorization: `Bearer ${opts.apiKey}`, Accept: 'text/event-stream' },
          signal: abort.signal,
        });
        if (stopped) return;
        if (response.status === 401 || response.status === 403) {
          setState('unauthorized', `HTTP ${response.status}`);
          return;
        }
        if (!response.ok || !response.body) {
          detail = `HTTP ${response.status}`;
          await response.body?.cancel().catch(() => undefined);
        } else {
          const feed = createSseParser(onEvent);
          const reader = response.body.getReader();
          for (;;) {
            const { done, value } = await reader.read();
            if (done || stopped) break;
            if (value) feed(value);
          }
          detail = 'поток закрыт';
        }
      } catch (error) {
        if (stopped) return;
        detail = error instanceof Error ? error.message : String(error);
      }
      if (stopped) return;
      setState('reconnecting', detail);
      await sleep(delay);
      delay = Math.min(delay * 2, MAX_DELAY_MS);
    }
  };

  void run();

  return {
    stop() {
      if (stopped) return;
      stopped = true;
      abort?.abort();
      setState('stopped');
    },
  };
}

function readState(data: string): string | undefined {
  try {
    const parsed = JSON.parse(data) as { state?: unknown };
    return typeof parsed.state === 'string' ? parsed.state : undefined;
  } catch {
    return undefined;
  }
}
