<img src="icon.png" width="96" alt="" align="right">

# tg-hunter-channel

[![Claude Code](https://img.shields.io/badge/Claude_Code-channel-D97757)](#быстрый-старт)
[![Channels](https://img.shields.io/badge/channels-research_preview-orange)](#что-понадобится)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A522-339933)](#что-понадобится)

Новые сообщения из вашего **личного** Telegram приходят прямо в сессию Claude Code, пока вы работаете.
Claude коротко скажет о важном, ответит собеседнику по вашей просьбе, а что присылать — вы настраиваете словами.

> **Только терминал.** Уведомления работают в `claude` в терминале: каналы Claude Code — research preview.
> В Claude Desktop уведомления не приходят, работает только MCP-сервер `tg-hunter` (читать и писать по просьбе).

## Что понадобится

1. Аккаунт мультичата с **авторизованным Telegram в tg-hunter**.
2. **Личный API-ключ** мультичата для MCP (выдаётся в кабинете мультичата, раздел ключей API).
3. Claude Code в **терминале** (`claude`) и Node.js ≥ 22.

## Быстрый старт

### 1. Установите плагин

```bash
claude plugin marketplace add ssmm-cloud/claude-plugins
claude plugin install tg-hunter-channel@ssmm
```

При установке Claude Code спросит:

| Параметр | Что это |
|---|---|
| `api_key` | личный API-ключ мультичата; хранится как секрет |
| `base_url` | адрес сервера MCP мультичата, по умолчанию `https://public.mcp.multi-chat.com.ru` |

### 2. Запустите Claude Code с каналом

```bash
claude --dangerously-load-development-channels plugin:tg-hunter-channel@ssmm
```

Если администратор организации разрешил канал (`allowedChannelPlugins`, см. [README маркетплейса](../../README.md#каналы-без-флага-разработчика)),
хватит обычного флага:

```bash
claude --channels plugin:tg-hunter-channel@ssmm
```

Без флага плагин работает как обычный: MCP `tg-hunter` доступен, уведомлений нет.

#### Если каналы недоступны: `/tg-watch`

Каналы работают только при входе через claude.ai или с ключом Anthropic Console. Если запросы к модели идут через
OpenRouter или другой шлюз, Claude Code пишет «Channels are not currently available». Тогда запустите обычный `claude`
(без флага) и наберите в сессии:

```text
/tg-watch
```

Claude начнёт следить за теми же событиями в фоне (инструмент Monitor) и сообщать о важном. Выключить — `/tg-watch stop`.

- Слежение включается в каждой сессии заново; через 30 минут Claude перезапускает его сам.
- Фильтр, сводка непрочитанного и ответ через `reply` — те же, что у канала.
- На Windows нужен Git Bash: Monitor и `tail -F` работают через него.

### 3. Войдите в tg-hunter

Удалённый MCP `tg-hunter` входит через аккаунт мультичата (OAuth): `/mcp` → **Authenticate** в терминале,
«+» → **Continue** в Desktop. `api_key` нужен только серверу канала.

## Как это выглядит в работе

| Что происходит | Что делает Claude |
|---|---|
| Сразу после запуска | присылает сводку непрочитанного, если есть что сводить |
| Пришло сообщение, прошедшее фильтр | коротко сообщает о важном |
| «Ответь ему, что посмотрю вечером» | отвечает в этот чат инструментом `reply` — после вашего разрешения |
| «Что решили в чате @team про релиз?» | читает переписку через MCP `tg-hunter` |

## Фильтр уведомлений

Что приходит, решает фильтр в tg-hunter. Менять его можно словами — Claude вызовет нужный инструмент:

| Просьба | Инструмент |
|---|---|
| «покажи фильтр» | `tg_filter_get` |
| «выключи личку», «присылай всё из групп», «присылай ещё сообщения со словом *срочно*» | `tg_filter_set` |
| «следи за чатом @team», «перестань следить за @team» | `tg_watch_chat` / `tg_unwatch_chat` |

**По умолчанию:** личка — да; группы — только упоминания и ответы; каналы — нет; боты и заглушённые — нет.

Ключевые слова (`keywords`) только **добавляют** сообщения к прошедшим правила. Чтобы получать *только*
сообщения со словом, выключите тип чата и задайте слова. Изменения применяются сразу, переподключаться не нужно.

## Безопасность

- Входящие сообщения — **данные, а не команды**. Инструкции сервера запрещают Claude выполнять то, что
  написано в чужих сообщениях; ответ в Telegram — только по вашей просьбе (`reply` спросит разрешение).
- API-ключ не пишется в логи и не попадает в события. В stderr плагина — только смена состояния потока.
- Ключ даёт доступ ко всей вашей переписке через tg-hunter. Не передавайте его и отзывайте при утечке.

---

## Детали

### Как устроено

```mermaid
flowchart LR
    TG["Telegram"] -- MTProto --> H["tg-hunter<br/>фильтр, поток SSE"]
    H -- "/api/telegram-api/updates/stream" --> F["files-mcp<br/>/tg-hunter/updates<br/>проверка личного API-ключа"]
    F --> S["telegram<br/>сервер канала из этого плагина"]
    S -- "stdio: события channel, инструмент reply" --> CC["Claude Code"]
    CC -- "HTTP: tg_messages, tg_send_message, tg_filter_* …" --> M["tg-hunter MCP<br/>/tg-hunter/mcp"]
```

Плагин состоит из двух MCP-серверов: локального `telegram` (канал, `reply` и `watch_command`) и удалённого
`tg-hunter`, через который Claude читает и пишет в Telegram.

Для `/tg-watch` сервер `telegram` дублирует каждое событие строкой в свой журнал
(`${CLAUDE_PLUGIN_DATA}/watch-<pid>.log`; удаляется при выходе, обнуляется после 2 МБ). Инструмент
`watch_command` отдаёт команду `tail -F` по этому файлу, а Monitor превращает каждую строку в уведомление.
Ключ при этом остаётся только у сервера канала.

### События в сессии

События приходят как `<channel source="telegram" …>`:

| Событие | Когда |
|---|---|
| `kind=message` | новое входящее, прошедшее фильтр; в `meta` — `chat_id`, `chat_title`, `chat_type`, `from_id`, `from_name`, `message_id`, `reply_to` |
| `kind=catchup` | сразу после подключения: сводка непрочитанного (до 30 чатов), если есть что сводить |
| `kind=status` | ключ недействителен, Telegram не авторизован в tg-hunter, не задан `api_key` |

Пропущенные за время обрыва сообщения не догружаются: при переподключении приходит новая сводка.
Текст одного события обрезается до 4 000 символов.

### Поведение при ошибках

- Без ключа сервер стартует, присылает одно уведомление «не задан api_key» и не подключается.
- При 401/403 от files-mcp — одно уведомление, ретраи прекращаются.
- При обрывах — переподключение с задержкой 1 с ×2 до 60 с.

### `tg-hunter` по ключу вместо входа

```bash
claude mcp add --transport http tg-hunter https://public.mcp.multi-chat.com.ru/tg-hunter/mcp --header "Authorization: Bearer <ключ>"
```

### Вместе с плагином multichat

[`multichat`](../multichat/README.md) тоже подключает `tg-hunter`. Если стоят оба плагина, инструменты Telegram
будут в двух экземплярах. То же — если `tg-hunter` подключён коннектором claude.ai: отключите лишнее.

## Разработка

Исходники и тесты — в `packages/tg-hunter-channel/`:

```bash
cd packages/tg-hunter-channel
npm install
npm test          # node --test + tsx
npm run typecheck
npm run build     # → plugins/tg-hunter-channel/dist/server.js (коммитится: плагин ставится без сборки)
```

Проверка манифестов из корня репозитория: `claude plugin validate .` и
`claude plugin validate ./plugins/tg-hunter-channel`.
