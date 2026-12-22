# claude-plugins

Маркетплейс плагинов ssmm для Claude Code. Имя маркетплейса — **`ssmm`**.

| Плагин | Что делает |
|---|---|
| [`tg-hunter-channel`](plugins/tg-hunter-channel/README.md) | Канал: новые сообщения из личного Telegram (tg-hunter) приходят в сессию, плюс MCP `tg-hunter` |
| [`multichat`](plugins/multichat/README.md) | Удалённые MCP мультичата по личному ключу: generation, media, audio, vision, web-search, vk, tg-hunter |

## Подключить у себя

Claude Code берёт git-доступ, который уже настроен на машине: SSH-ключ без пароля (или в ssh-agent) либо
сохранённый логин для HTTPS. Пароль он не спросит — без доступа `add` упадёт.

```
claude plugin marketplace add git@gitlab.com:SSMM_AI/vk-boss-core/claude-plugins.git
claude plugin install tg-hunter-channel@ssmm
```

Обновить: `claude plugin marketplace update ssmm`.

### Claude Desktop

Окно «Add marketplace» в Desktop принимает только `owner/repo` с GitHub или `https://`-адрес и забирает
репозиторий не вашим git, поэтому приватный GitLab ему недоступен. Для него есть публичное зеркало на GitHub:

```
Slowmoney/claude-plugins
```

Основной репозиторий — GitLab; зеркало обновляется пушем `git push github main`.

## Раздать команде через проект

В `.claude/settings.json` репозитория, где плагин нужен:

```json
{
  "extraKnownMarketplaces": {
    "ssmm": { "source": { "source": "git", "url": "git@gitlab.com:SSMM_AI/vk-boss-core/claude-plugins.git", "ref": "main" } }
  },
  "enabledPlugins": { "tg-hunter-channel@ssmm": true }
}
```

Маркетплейс подключится, когда человек отметит папку доверенной. Сам плагин ставится отдельно:
`claude plugin install tg-hunter-channel@ssmm --scope project`.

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
`claude plugin validate .` и `claude plugin validate ./plugins/<имя>`.
