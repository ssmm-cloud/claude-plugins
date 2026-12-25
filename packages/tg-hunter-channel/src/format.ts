import type { ConnState } from './sse.ts';

/** Страница tg-boss: вход аккаунтом, затем вход в Telegram по QR-коду (та же, что даёт files-mcp). */
export const CONNECT_URL = 'https://new.telegram-boss.ru/connect/telegram';

/** Событие `message` потока tg-hunter (`UpdateMessagePayload` в tg-hunter). */
export interface UpdateMessagePayload {
  chatId: string;
  chatTitle: string;
  chatType: 'private' | 'group' | 'channel';
  fromId: string;
  fromName: string;
  fromUsername?: string;
  messageId: number;
  replyToMessageId?: number;
  text: string;
  hasMedia: boolean;
  mediaType?: string;
  date: number;
}

/** Строка сводки `catchup` (`CatchupChat` в tg-hunter). */
export interface CatchupChat {
  chatId: string;
  chatTitle: string;
  chatType: 'private' | 'group' | 'channel';
  unreadCount: number;
  unreadMentions: number;
  lastMessage?: { fromName: string; text: string; date: number };
}

/** Параметры `notifications/claude/channel`: ключи meta — только `[A-Za-z0-9_]`, значения — строки. */
export interface ChannelNotice {
  content: string;
  meta: Record<string, string>;
}

export const MAX_CONTENT = 4000;
const TRUNCATED = '…(обрезано)';
const CATCHUP_PREVIEW = 200;

export function formatMessage(p: UpdateMessagePayload): ChannelNotice {
  const media = p.hasMedia ? `[медиа: ${p.mediaType ?? 'файл'}]` : '';
  const content = p.text && media ? `${p.text}\n${media}` : p.text || media || '[пустое сообщение]';
  const meta: Record<string, string> = {
    kind: 'message',
    chat_id: metaValue(p.chatId),
    chat_title: metaValue(p.chatTitle),
    chat_type: metaValue(p.chatType),
    from_id: metaValue(p.fromId),
    from_name: metaValue(p.fromName),
    message_id: String(p.messageId),
  };
  if (p.replyToMessageId !== undefined) meta.reply_to = String(p.replyToMessageId);
  return { content: clip(defuseTags(content), MAX_CONTENT, TRUNCATED), meta };
}

export function formatCatchup(chats: CatchupChat[]): ChannelNotice | null {
  if (chats.length === 0) return null;
  const lines = chats.map((c) => {
    let line = `• ${c.chatTitle}: ${c.unreadCount} непрочит.`;
    if (c.unreadMentions > 0) line += `, ${c.unreadMentions} упомин.`;
    if (c.lastMessage) {
      const text = clip(c.lastMessage.text.replace(/\s+/g, ' ').trim(), CATCHUP_PREVIEW, '…');
      line += ` — ${c.lastMessage.fromName}: ${text}`;
    }
    return line;
  });
  return {
    content: clip(defuseTags(`Пока тебя не было:\n${lines.join('\n')}`), MAX_CONTENT, TRUNCATED),
    meta: { kind: 'catchup', chats: String(chats.length) },
  };
}

export function formatState(s: ConnState | 'no_session', _detail?: string): ChannelNotice | null {
  switch (s) {
    case 'unauthorized':
      return status(
        s,
        'Ключ tg-hunter недействителен или отозван — уведомления из Telegram остановлены. ' +
          'Укажи действующий личный API-ключ в настройках плагина (/plugin → tg-hunter-channel) и перезапусти сессию.',
      );
    case 'no_session':
      return status(
        s,
        'Telegram не авторизован в tg-hunter — уведомлений не будет. Расскажи пользователю, как подключить: ' +
          `1) открыть ${CONNECT_URL} ; 2) войти тем же аккаунтом, что подключён к ассистенту; ` +
          '3) в Telegram на телефоне: Настройки → Устройства → Подключить устройство — и отсканировать QR-код со страницы ' +
          '(или войти по номеру). Канал переподключится сам.',
      );
    default:
      return null;
  }
}

export function formatMissingKey(): ChannelNotice {
  return status(
    'no_api_key',
    'Не задан api_key канала Telegram — уведомления выключены. Открой /plugin → tg-hunter-channel → настройки, ' +
      'укажи личный API-ключ и перезапусти сессию.',
  );
}

function status(state: string, content: string): ChannelNotice {
  return { content, meta: { kind: 'status', state } };
}

const META_MAX = 128;

/**
 * Значения meta становятся атрибутами тега `<channel …>`, а имена и названия чатов задаёт собеседник.
 * Убираем переводы строк и управляющие символы, кавычки и угловые скобки, ограничиваем длину.
 */
function metaValue(value: string): string {
  const flat = value
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/"/g, "'")
    .replace(/</g, '‹')
    .replace(/>/g, '›')
    .replace(/\s+/g, ' ')
    .trim();
  return clip(flat, META_MAX, '…');
}

/** Текст третьих лиц не должен закрывать тег канала или открывать поддельный. */
function defuseTags(text: string): string {
  return text.replace(/<(\/?)(channel)/gi, '‹$1$2');
}

/** Обрезает до `max` UTF-16-единиц вместе с пометкой и не рвёт суррогатную пару. */
function clip(text: string, max: number, suffix: string): string {
  if (text.length <= max) return text;
  let head = text.slice(0, max - suffix.length);
  const last = head.charCodeAt(head.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) head = head.slice(0, -1);
  return head + suffix;
}
