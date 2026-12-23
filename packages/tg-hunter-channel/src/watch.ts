import { appendFileSync, mkdirSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  type CatchupChat,
  formatCatchup,
  formatMessage,
  formatMissingKey,
  formatState,
  type UpdateMessagePayload,
} from './format.ts';
import type { ConnState, SseEvent } from './sse.ts';

/**
 * Запасной путь, когда каналы Claude Code недоступны (например, запросы к модели идут через шлюз):
 * сервер канала дописывает каждое событие одной строкой в свой журнал, а сессия следит за ним
 * через Monitor + `tail -F`. Одна строка — одно уведомление, поэтому переводов строк внутри нет.
 */

export const WATCH_TEXT_MAX = 1000;
export const WATCH_LOG_MAX_BYTES = 2 * 1024 * 1024;
export const WATCH_LOG_STALE_MS = 24 * 3600_000;
const TRUNCATED = '…(обрезано)';

export function formatWatchEvent(e: SseEvent): string | null {
  try {
    if (e.event === 'message') return formatWatchMessage(JSON.parse(e.data) as UpdateMessagePayload);
    if (e.event === 'catchup') {
      const notice = formatCatchup((JSON.parse(e.data) as { chats?: CatchupChat[] }).chats ?? []);
      if (!notice) return null;
      return `TG catchup chats=${notice.meta.chats}: ${oneLine(notice.content, 4000)}`;
    }
    if (e.event === 'status') {
      const state = (JSON.parse(e.data) as { state?: unknown }).state;
      if (state === 'connected') return 'TG status connected';
      if (state === 'no_session') return statusLine('no_session', formatState('no_session')?.content);
    }
  } catch {
    return null;
  }
  return null;
}

/** Состояния клиента потока: обрыв и недействительный ключ. Остальные — без строки. */
export function formatWatchState(s: ConnState, detail?: string): string | null {
  if (s === 'reconnecting') return `TG status reconnecting${detail ? ` (${oneLine(detail, 200)})` : ''}`;
  if (s === 'unauthorized') return statusLine('unauthorized', formatState('unauthorized')?.content);
  return null;
}

export function formatWatchMissingKey(): string {
  return statusLine('no_api_key', formatMissingKey().content);
}

function formatWatchMessage(p: UpdateMessagePayload): string {
  const n = formatMessage(p);
  const m = n.meta;
  let head = `TG message chat_id=${m.chat_id} chat="${m.chat_title}" type=${m.chat_type} from="${m.from_name}" message_id=${m.message_id}`;
  if (m.reply_to) head += ` reply_to=${m.reply_to}`;
  return `${head}: ${oneLine(n.content, WATCH_TEXT_MAX)}`;
}

function statusLine(state: string, content: string | undefined): string {
  return `TG status ${state}: ${oneLine(content ?? '', 500)}`;
}

/** Переводы строк → ` ⏎ `, управляющие символы → пробел, обрезка без разрыва суррогатной пары. */
function oneLine(text: string, max: number): string {
  const flat = text
    .replace(/\r\n|\r|\n/g, ' ⏎ ')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .trim();
  if (flat.length <= max) return flat;
  let head = flat.slice(0, max - TRUNCATED.length);
  const last = head.charCodeAt(head.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) head = head.slice(0, -1);
  return head + TRUNCATED;
}

export interface WatchLog {
  path: string;
  append(line: string): void;
  lineCount(): number;
  close(): void;
}

/** Журнал слежения: создаётся пустым, при переполнении обнуляется (`tail -F` это переживает), close() удаляет. */
export function createWatchLog(opts: { dir: string; name: string; maxBytes?: number }): WatchLog {
  const path = join(opts.dir, opts.name);
  const maxBytes = opts.maxBytes ?? WATCH_LOG_MAX_BYTES;
  let bytes = 0;
  let lines = 0;
  try {
    mkdirSync(opts.dir, { recursive: true });
    writeFileSync(path, '');
  } catch {
    // Нет журнала — нет и слежения; канал при этом работает.
  }
  return {
    path,
    append(line) {
      const chunk = `${line}\n`;
      const size = Buffer.byteLength(chunk);
      try {
        if (bytes > 0 && bytes + size > maxBytes) {
          writeFileSync(path, '');
          bytes = 0;
          lines = 0;
        }
        appendFileSync(path, chunk);
        bytes += size;
        lines += 1;
      } catch {
        // Ошибка записи не должна ронять сервер канала.
      }
    },
    lineCount: () => lines,
    close() {
      try {
        unlinkSync(path);
      } catch {
        // уже удалён
      }
    },
  };
}

/** Убирает журналы `watch-*.log`, не менявшиеся дольше `maxAgeMs`: остались от упавших процессов. */
export function removeStaleWatchLogs(dir: string, maxAgeMs = WATCH_LOG_STALE_MS): void {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return;
  }
  const now = Date.now();
  for (const name of names) {
    if (!/^watch-.*\.log$/.test(name)) continue;
    const p = join(dir, name);
    try {
      if (now - statSync(p).mtimeMs > maxAgeMs) unlinkSync(p);
    } catch {
      // гонка с другим процессом — не важно
    }
  }
}

/** Команда для Monitor. Путь — с прямыми слэшами (Git Bash на Windows), в одинарных кавычках. */
export function watchCommand(path: string, fromLine: number): string {
  const p = path.replace(/\\/g, '/').replace(/'/g, `'\\''`);
  return `tail -n +${Math.max(1, Math.floor(fromLine))} -F '${p}'`;
}
