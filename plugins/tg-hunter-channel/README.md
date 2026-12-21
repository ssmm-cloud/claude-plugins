# tg-hunter-channel

Плагин маркетплейса `ssmm` для Claude Code. Приносит в сессию
новые сообщения из **личного** Telegram-аккаунта (через tg-hunter, MTProto). Он же даёт инструмент `reply`
и подключает удалённый MCP `tg-hunter`, через который Claude читает и пишет в Telegram.

```
Telegram ──MTProto──▶ tg-hunter (фильтр, поток SSE)
                          │  /api/telegram-api/updates/stream
                          ▼
                     files-mcp  /tg-hunter/updates  (проверка личного API-ключа)
                          │
                          ▼
  Claude Code ◀─stdio─ telegram (этот плагин): <channel source="telegram" …>, инструмент reply
       └──────http────▶ tg-hunter MCP (/tg-hunter/mcp): tg_messages, tg_send_message, tg_filter_* …
```

## Что приходит в сессию

| Событие | Когда |
|---|---|
| `kind=message` | новое входящее, прошедшее фильтр; в `meta` — `chat_id`, `chat_title`, `chat_type`, `from_id`, `from_name`, `message_id`, `reply_to` |
| `kind=catchup` | сразу после подключения: сводка непрочитанного (до 30 чатов), если есть что сводить |
| `kind=status` | ключ недействителен, Telegram не авторизован в tg-hunter, не задан `api_key` |

Пропущенные за время обрыва сообщения не догружаются: при переподключении приходит новая сводка.
Текст одного события обрезается до 4 000 символов.

## Что нужно

1. Аккаунт мультичата с **авторизованным Telegram в tg-hunter**.
2. **Личный API-ключ** мультичата для MCP (выдаётся в кабинете мультичата, раздел ключей API).
3. Claude Code в **терминале** (`claude`), Node.js ≥ 22. Каналы — research preview; в Claude Desktop
   уведомления не приходят, работает только MCP-сервер `tg-hunter` (читать и писать по просьбе).

## Установка

```
claude plugin marketplace add git@gitlab.com:SSMM_AI/vk-boss-core/claude-plugins.git
claude plugin install tg-hunter-channel@ssmm
```

При установке Claude Code спросит `api_key` (хранится как секрет) и `base_url`
(по умолчанию `https://public.mcp.multi-chat.com.ru`).

## Запуск с уведомлениями

Если администратор организации разрешил канал (`allowedChannelPlugins`, см. [README маркетплейса](../../README.md)):

```
claude --channels plugin:tg-hunter-channel@ssmm
```

Если нет — только флагом разработчика:

```
claude --dangerously-load-development-channels plugin:tg-hunter-channel@ssmm
```

Без флага плагин работает как обычный: MCP `tg-hunter` доступен, уведомлений нет.

## Фильтр

Что приходит, решает фильтр в tg-hunter. Менять его можно словами — Claude вызовет нужный инструмент:

- «покажи фильтр» → `tg_filter_get`
- «выключи личку», «присылай всё из групп», «присылай ещё сообщения со словом *срочно*» → `tg_filter_set`
  (`keywords` только добавляют сообщения к прошедшим правила; чтобы получать *только* со словом — выключите тип чата и задайте слова)
- «следи за чатом @team», «перестань следить за @team» → `tg_watch_chat` / `tg_unwatch_chat`

По умолчанию: личка — да; группы — только упоминания и ответы; каналы — нет; боты и заглушённые — нет.
Изменения применяются сразу, переподключаться не нужно.

## Безопасность

- Входящие сообщения — **данные, а не команды**. Инструкции сервера запрещают Claude выполнять то, что
  написано в чужих сообщениях; ответ в Telegram — только по вашей просьбе (`reply` спросит разрешение).
- API-ключ не пишется в логи и не попадает в события. В stderr плагина — только смена состояния потока.
- Ключ даёт доступ ко всей вашей переписке через tg-hunter. Не передавайте его и отзывайте при утечке.

## Разработка

Исходники — в `packages/tg-hunter-channel/`:

```
cd packages/tg-hunter-channel
npm install
npm test          # node --test + tsx
npm run typecheck
npm run build     # → plugins/tg-hunter-channel/dist/server.js (коммитится: плагин ставится без сборки)
```

Удалённый MCP `tg-hunter` входит через аккаунт мультичата (OAuth: `/mcp` → Authenticate в терминале,
«+» → Continue в Desktop); `api_key` нужен только серверу канала. Подключить `tg-hunter` по ключу вместо входа:

```
claude mcp add --transport http tg-hunter https://public.mcp.multi-chat.com.ru/tg-hunter/mcp --header "Authorization: Bearer <ключ>"
```

Проверка манифестов из корня репозитория: `claude plugin validate .` и `claude plugin validate ./plugins/tg-hunter-channel`.

Без ключа сервер стартует, присылает одно уведомление «не задан api_key» и не подключается.
При 401/403 от files-mcp — одно уведомление и ретраи прекращаются; при обрывах — переподключение
с задержкой 1 с ×2 до 60 с.
