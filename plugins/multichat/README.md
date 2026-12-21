# multichat

Плагин маркетплейса `ssmm`: удалённые MCP-серверы мультичата в Claude Code по **личному API-ключу**.
Платные действия списываются с баланса того, чей ключ.

| Сервер | Адрес | Что умеет |
|---|---|---|
| `generation` | `/generation/mcp` | картинки |
| `media` | `/media/mcp` | видео |
| `audio` | `/audio/mcp` | озвучка, песни, звуковые эффекты |
| `vision` | `/vision/mcp` | распознавание изображений |
| `web-search` | `/web-search/mcp` | веб-поиск |
| `vk` | `/vk/mcp` | VK от имени вашего аккаунта |
| `tg-hunter` | `/tg-hunter/mcp` | личный Telegram через tg-hunter |

В плагин вошли только серверы, которые сами проверяют ключ. Остальные серверы files-mcp (`files`, `memory`,
`presentations` и другие) узнают пользователя по заголовку, который ставит бэкенд мультичата; из Claude Code
они не поймут, чьи это данные, поэтому их здесь нет.

## Установка

```
claude plugin marketplace add git@gitlab.com:SSMM_AI/vk-boss-core/claude-plugins.git
claude plugin install multichat@ssmm
```

В Claude Desktop маркетплейс добавляется по зеркалу `Slowmoney/claude-plugins`.

При установке Claude Code спросит `api_key` (хранится как секрет) и `base_url`
(по умолчанию `https://public.mcp.multi-chat.com.ru`).

## Если сервер отвечает 401

Ключ верный, а инструменты падают с 401 — значит, секретный `api_key` не подставился в заголовок.
Тогда подключите нужный сервер вручную, например:

```
claude mcp add --transport http multichat-vk https://public.mcp.multi-chat.com.ru/vk/mcp --header "Authorization: Bearer <ключ>"
```

## Вместе с другими плагинами

- `tg-hunter-channel` тоже подключает `tg-hunter`. Если стоят оба, инструменты Telegram будут в двух экземплярах.
- Если эти же серверы подключены коннекторами claude.ai, инструменты тоже задвоятся — отключите лишнее.
