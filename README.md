# Плагины мультичата для Claude

[![Claude Code](https://img.shields.io/badge/Claude_Code-marketplace-D97757)](#быстрый-старт)
[![Claude Desktop](https://img.shields.io/badge/Claude_Desktop-supported-D97757)](#claude-desktop)
[![Plugins](https://img.shields.io/badge/plugins-2-4C7CF0)](#плагины)
[![MCP](https://img.shields.io/badge/MCP-7_servers-555)](plugins/multichat/README.md)

Маркетплейс `ssmm` подключает возможности мультичата к Claude Code и Claude Desktop. Claude начинает рисовать,
делать видео и звук, искать в интернете, работать с VK и с вашим личным Telegram, а вход идёт через ваш аккаунт
мультичата.

## Плагины

| Плагин | Что даёт | Где работает |
|---|---|---|
| <img src="plugins/multichat/icon.png" width="40" alt=""> [**multichat**](plugins/multichat/README.md) | Семь MCP-серверов мультичата: картинки, видео, озвучка и музыка, распознавание изображений, веб-поиск, VK, личный Telegram | Claude Code в терминале и Claude Desktop |
| <img src="plugins/tg-hunter-channel/icon.png" width="40" alt=""> [**tg-hunter-channel**](plugins/tg-hunter-channel/README.md) | Новые сообщения из личного Telegram приходят прямо в сессию Claude Code; ответ одной фразой, фильтр словами | Уведомления — только `claude` в терминале; MCP `tg-hunter` — везде |

## Быстрый старт

### Claude Code в терминале

```bash
claude plugin marketplace add ssmm-cloud/claude-plugins
claude plugin install multichat@ssmm
claude plugin install tg-hunter-channel@ssmm
```

Ставьте только нужные плагины: они независимы.

### Claude Desktop

1. **Customize → Plugins → Add marketplace**.
2. URL: `ssmm-cloud/claude-plugins` → **Sync**.
3. Установите нужные плагины из списка.

### Вход

Серверы `multichat` входят через аккаунт мультичата (OAuth):

- **Claude Desktop:** у каждого сервера «+» → **Continue** → вход в аккаунт мультичата.
- **Терминал:** `/mcp` → выбрать сервер → **Authenticate**.

Каналу `tg-hunter-channel` дополнительно нужен личный API-ключ мультичата — подробности
в [его README](plugins/tg-hunter-channel/README.md).

Подробно — все способы подключения (плагин, вручную по одному серверу, коннектор claude.ai), отдельный профиль
и частые проблемы: [docs/connect-mcp.md](docs/connect-mcp.md).

### Обновление

```bash
claude plugin marketplace update ssmm
```

В Desktop — **Sync** у маркетплейса.

## Что можно попросить

После установки достаточно писать Claude обычными словами:

- «Нарисуй обложку для поста про осенний фестиваль»
- «Озвучь этот текст» или «Сочини короткую песню про наш отдел»
- «Что написано на этом скриншоте?»
- «Найди в интернете свежие новости по теме и дай ссылки»
- «Покажи последние посты со стены сообщества и комментарии к ним»
- «Что мне писали в рабочем чате за сегодня?»

Полный список возможностей — в README плагинов: [multichat](plugins/multichat/README.md),
[tg-hunter-channel](plugins/tg-hunter-channel/README.md).

---

## Для команд и администраторов

### Раздать плагины команде через проект

В `.claude/settings.json` репозитория, где нужны плагины:

```json
{
  "extraKnownMarketplaces": {
    "ssmm": { "source": { "source": "github", "repo": "ssmm-cloud/claude-plugins" } }
  },
  "enabledPlugins": { "multichat@ssmm": true, "tg-hunter-channel@ssmm": true }
}
```

Маркетплейс подключится, когда человек отметит папку доверенной. Сами плагины ставятся отдельно:

```bash
claude plugin install multichat@ssmm --scope project
claude plugin install tg-hunter-channel@ssmm --scope project
```

### Каналы без флага разработчика

По умолчанию канал из этого маркетплейса запускается только с `--dangerously-load-development-channels`.
Чтобы работал обычный `--channels`, администратор организации (claude.ai Team/Enterprise или Console) выставляет
в управляемых настройках:

```json
{
  "channelsEnabled": true,
  "allowedChannelPlugins": [{ "marketplace": "ssmm", "plugin": "tg-hunter-channel" }]
}
```

После этого:

```bash
claude --channels plugin:tg-hunter-channel@ssmm
```

---

## Устройство репозитория

| Путь | Что там |
|---|---|
| `.claude-plugin/marketplace.json` | список плагинов маркетплейса `ssmm` |
| `plugins/<имя>/` | то, что копируется при установке: манифест, собранный `dist/`, README |
| `packages/<имя>/` | исходники и тесты (в плагин не попадают) |

При установке Claude Code ничего не собирает, а при `package-lock.json` в папке плагина ещё и запускает
`npm install`. Поэтому исходники и lock-файл живут в `packages/`, а собранный `dist/` коммитится в `plugins/`.

Адреса в `plugin.json` пишутся напрямую: Desktop не подставляет `${user_config.…}` в адрес MCP-сервера.

## Разработка

- **Новый плагин:** папка в `plugins/` с `.claude-plugin/plugin.json` и строка в `marketplace.json`.
- **Проверка:** `claude plugin validate .` и `claude plugin validate ./plugins/<имя>`.
- **Версия:** изменённому плагину поднимайте `version` в `plugin.json` — иначе у установивших он может
  не обновиться.
- **Где править:** изменения пушатся в GitLab — [gitlab.com/oki_sch/claude-plugins](https://gitlab.com/oki_sch/claude-plugins). Публичный
  [ssmm-cloud/claude-plugins](https://github.com/ssmm-cloud/claude-plugins) на GitHub — его зеркало: обновляется сам после каждого пуша, напрямую в него не коммитить.
- **Ветка `main` защищена:** пушат в неё мейнтейнеры, остальные присылают merge request в GitLab.
