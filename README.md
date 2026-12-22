# claude-plugins

Маркетплейс плагинов ssmm для Claude Code. Имя маркетплейса — **`ssmm`**.

| Плагин | Что делает |
|---|---|
| [`tg-hunter-channel`](plugins/tg-hunter-channel/README.md) | Канал: новые сообщения из личного Telegram (tg-hunter) приходят в сессию, плюс MCP `tg-hunter` |
| [`multichat`](plugins/multichat/README.md) | Удалённые MCP мультичата со входом через аккаунт мультичата: generation, media, audio, vision, web-search, vk, tg-hunter |

Репозиторий публичный: https://gitlab.com/oki_sch/claude_plugins

## Подключить у себя

**Claude Code в терминале:**

```
claude plugin marketplace add https://gitlab.com/oki_sch/claude_plugins.git
claude plugin install multichat@ssmm
claude plugin install tg-hunter-channel@ssmm
```

**Claude Desktop:** Customize → Plugins → Add marketplace → URL `https://gitlab.com/oki_sch/claude_plugins.git` → Sync, затем установить
нужные плагины из списка.

Обновить: `claude plugin marketplace update ssmm` (в Desktop — Sync у маркетплейса).

## Раздать команде через проект

В `.claude/settings.json` репозитория, где плагин нужен:

```json
{
  "extraKnownMarketplaces": {
    "ssmm": { "source": { "source": "git", "url": "https://gitlab.com/oki_sch/claude_plugins.git", "ref": "main" } }
  },
  "enabledPlugins": { "multichat@ssmm": true, "tg-hunter-channel@ssmm": true }
}
```

Маркетплейс подключится, когда человек отметит папку доверенной. Сами плагины ставятся отдельно:
`claude plugin install multichat@ssmm --scope project` (и так же для `tg-hunter-channel`).

## Каналы без флага разработчика

По умолчанию канал из своего маркетплейса запускается только с
`--dangerously-load-development-channels`. Чтобы работал обычный `--channels`, администратор организации
(claude.ai Team/Enterprise или Console) выставляет в управляемых настройках:

```json
{
  "channelsEnabled": true,
  "allowedChannelPlugins": [{ "marketplace": "ssmm", "plugin": "tg-hunter-channel" }]
}
```

После этого: `claude --channels plugin:tg-hunter-channel@ssmm`.

## Устройство

```
.claude-plugin/marketplace.json   список плагинов
plugins/<имя>/                    то, что копируется при установке: манифест, собранный dist/, README
packages/<имя>/                   исходники и тесты (в плагин не попадают)
```

При установке Claude Code ничего не собирает, а при `package-lock.json` в папке плагина ещё и запускает
`npm install`. Поэтому исходники и lock-файл живут в `packages/`, а собранный `dist/` коммитится в `plugins/`.

Новый плагин: папка в `plugins/` с `.claude-plugin/plugin.json`, строка в `marketplace.json`, проверка
`claude plugin validate .` и `claude plugin validate ./plugins/<имя>`. Изменённому плагину поднимайте
`version` в `plugin.json` — иначе у установивших он может не обновиться.

Адреса в `plugin.json` пишутся напрямую: Desktop не подставляет `${user_config.…}` в адрес MCP-сервера.

`main` защищена: изменения — через ветку и merge request.
