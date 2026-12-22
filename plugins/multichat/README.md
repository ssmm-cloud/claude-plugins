# multichat

Плагин маркетплейса `ssmm`: удалённые MCP-серверы мультичата в Claude Code. Вход — через аккаунт
мультичата (OAuth, `sso.api-ssmm.ru`). Платные действия списываются с баланса того, кто вошёл.

| Сервер | Адрес | Что умеет |
|---|---|---|
| `generation` | `/generation/mcp` | картинки |
| `media` | `/media/mcp` | видео |
| `audio` | `/audio/mcp` | озвучка, песни, звуковые эффекты |
| `vision` | `/vision/mcp` | распознавание изображений |
| `web-search` | `/web-search/mcp` | веб-поиск |
| `vk` | `/vk/mcp` | VK от имени вашего аккаунта |
| `tg-hunter` | `/tg-hunter/mcp` | личный Telegram через tg-hunter |

В плагин вошли только серверы, которые сами проверяют, кто пришёл. Остальные серверы files-mcp (`files`, `memory`,
`presentations` и другие) узнают пользователя по заголовку, который ставит бэкенд мультичата; из Claude Code
они не поймут, чьи это данные, поэтому их здесь нет.

## Установка

```
claude plugin marketplace add https://gitlab.com/oki_sch/claude_plugins.git
claude plugin install multichat@ssmm
```

В Claude Desktop: Customize → Plugins → Add marketplace → `https://gitlab.com/oki_sch/claude_plugins.git`.

## Вход

- **Claude Desktop:** после установки у каждого сервера «+» → Continue → вход в аккаунт мультичата.
- **Claude Code в терминале:** `/mcp` → выбрать сервер → Authenticate.

Адреса в плагине записаны напрямую, без переменных: Desktop не подставляет `${user_config.…}` в адрес
коннектора. Другой адрес сервера — правьте `plugin.json` в своей копии.

## Вместо входа — личный API-ключ

Если OAuth не подходит, подключите сервер вручную с ключом:

```
claude mcp add --transport http multichat-vk https://public.mcp.multi-chat.com.ru/vk/mcp --header "Authorization: Bearer <ключ>"
```

## Вместе с другими плагинами

- `tg-hunter-channel` тоже подключает `tg-hunter`. Если стоят оба, инструменты Telegram будут в двух экземплярах.
- Если эти же серверы подключены коннекторами claude.ai, инструменты тоже задвоятся — отключите лишнее.
