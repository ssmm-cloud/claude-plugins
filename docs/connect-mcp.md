# Как подключить MCP мультичата к Claude Code

Инструкция для **Claude Code в терминале** (`claude`) и **вкладки Code в Claude Desktop**. Обе берут серверы
из одних и тех же мест, поэтому что подключено в одной, видно и в другой.

## Какой способ выбрать

| Способ | Когда подходит | Терминал | Desktop (Code) |
|---|---|---|---|
| [Плагин из маркетплейса](#1-плагин-из-маркетплейса-рекомендуется) | почти всегда: все серверы разом, обновления одной командой | да | да |
| [Вручную, по одному серверу](#2-вручную-по-одному-серверу) | нужны один-два сервера или вход по API-ключу | да | да |
| [Коннектор claude.ai](#3-коннектор-claudeai) | нужно ещё и в чате claude.ai / мобильном приложении | да* | да* |

\* Коннекторы claude.ai видны в Claude Code, только если вы вошли через аккаунт claude.ai
(см. [Отдельный профиль](#отдельный-профиль-openrouter-и-другие-шлюзы)).

Выберите **один** способ для каждого сервера. Если подключить один сервер двумя способами, инструменты задвоятся.

## Адреса серверов

Все серверы живут на `https://public.mcp.multi-chat.com.ru`. Вход — через аккаунт мультичата (OAuth).

| Сервер | Адрес | Что умеет |
|---|---|---|
| `generation` | `https://public.mcp.multi-chat.com.ru/generation/mcp` | картинки |
| `media` | `https://public.mcp.multi-chat.com.ru/media/mcp` | видео |
| `audio` | `https://public.mcp.multi-chat.com.ru/audio/mcp` | озвучка, музыка, звуковые эффекты |
| `vision` | `https://public.mcp.multi-chat.com.ru/vision/mcp` | распознавание изображений |
| `web-search` | `https://public.mcp.multi-chat.com.ru/web-search/mcp` | веб-поиск |
| `vk` | `https://public.mcp.multi-chat.com.ru/vk/mcp` | VK от имени вашего аккаунта |
| `tg-hunter` | `https://public.mcp.multi-chat.com.ru/tg-hunter/mcp` | личный Telegram: чтение и отправка |

Платные действия списываются с баланса мультичата того аккаунта, под которым выполнен вход.

---

## 1. Плагин из маркетплейса (рекомендуется)

### В терминале

```bash
claude plugin marketplace add ssmm-cloud/claude-plugins
claude plugin install multichat@ssmm
```

Затем запустите `claude`, наберите `/mcp`, выберите сервер и войдите в аккаунт мультичата в открывшемся браузере.
Каждый сервер входит отдельно — авторизуйте те, которыми будете пользоваться.

### В Claude Desktop

1. **Customize → Plugins → Add marketplace**.
2. Впишите `ssmm-cloud/claude-plugins` → **Sync**.
3. Установите плагин `multichat`.
4. У каждого нужного сервера нажмите **«+» → Continue** и войдите в аккаунт мультичата.

Плагин, установленный в Desktop, виден и в терминале, и наоборот.

### Обновление

```bash
claude plugin marketplace update ssmm
```

В Desktop — **Sync** у маркетплейса.

---

## 2. Вручную, по одному серверу

Команды выполняются в терминале. Desktop читает ту же настройку, поэтому сервер, добавленный здесь, появится
и во вкладке Code — после открытия новой сессии.

### Добавить сервер

```bash
claude mcp add --transport http --scope user multichat-generation https://public.mcp.multi-chat.com.ru/generation/mcp
```

- `multichat-generation` — любое имя; под ним сервер будет виден в `/mcp`.
- Адрес — из [таблицы](#адреса-серверов). Для остальных серверов повторите команду с другим именем и адресом.
- `--scope` — где сервер будет доступен:

| Scope | Где действует | Где хранится |
|---|---|---|
| `user` | во всех ваших проектах | `~/.claude.json` |
| `local` (по умолчанию) | только в текущей папке, только у вас | `~/.claude.json`, в разделе этой папки |
| `project` | у всех, кто открыл репозиторий | `.mcp.json` в корне репозитория |

Для личного пользования берите `user`.

### Войти

Запустите `claude` (или откройте новую сессию в Desktop), наберите `/mcp`, выберите сервер и войдите.
То же из терминала без сессии:

```bash
claude mcp login multichat-generation
```

### Проверить, убрать

```bash
claude mcp list
claude mcp get multichat-generation
claude mcp remove multichat-generation --scope user
```

### Вход по личному API-ключу вместо OAuth

Если вход через браузер не подходит (сервер, CI, нет браузера), передайте личный API-ключ мультичата заголовком:

```bash
claude mcp add --transport http --scope user multichat-vk https://public.mcp.multi-chat.com.ru/vk/mcp --header "Authorization: Bearer <ваш ключ>"
```

Ключ сохранится в `~/.claude.json` открытым текстом. Не используйте так `--scope project`: ключ попадёт
в репозиторий.

### Раздать серверы команде через репозиторий

Положите в корень репозитория `.mcp.json`:

```json
{
  "mcpServers": {
    "multichat-generation": { "type": "http", "url": "https://public.mcp.multi-chat.com.ru/generation/mcp" },
    "multichat-web-search": { "type": "http", "url": "https://public.mcp.multi-chat.com.ru/web-search/mcp" }
  }
}
```

Каждый, кто откроет репозиторий, один раз подтвердит серверы и войдёт своим аккаунтом через `/mcp`.
Ключей в `.mcp.json` не кладите.

---

## 3. Коннектор claude.ai

Коннектор подключается к аккаунту claude.ai и работает везде, где вы вошли этим аккаунтом: в чате claude.ai,
в приложениях и в Claude Code.

1. Откройте [claude.ai/customize/connectors](https://claude.ai/customize/connectors).
2. **+ Add → Add custom connector**.
3. Вставьте адрес сервера из [таблицы](#адреса-серверов) → **Continue**.
4. Способ входа — **OAuth** → **Add**, затем войдите в аккаунт мультичата.

На бесплатном плане claude.ai можно добавить только один свой коннектор. В Team и Enterprise коннекторы для
организации добавляют владельцы.

Из терминала то же делает команда (нужен вход в claude.ai на платном плане):

```bash
claude mcp add --web multichat-generation https://public.mcp.multi-chat.com.ru/generation/mcp
```

Коннекторы claude.ai видны в Claude Code, только когда вход выполнен аккаунтом claude.ai. Проверить — `/status`,
войти — `/login`. Выключить коннекторы claude.ai в конкретном проекте можно в `/mcp`.

---

## Отдельный профиль, OpenRouter и другие шлюзы

Если Claude Code запускается со своей папкой настроек (`CLAUDE_CONFIG_DIR`) или ходит к модели через
OpenRouter, ключ API или другой шлюз:

- **Коннекторы claude.ai не подключатся** — они работают только при входе аккаунтом claude.ai.
  Используйте плагин или ручное подключение.
- **Настройки профиля свои.** Серверы и плагины, добавленные в обычном `claude`, в таком профиле не видны.
  Повторите установку, запуская команды с той же переменной, например:

  ```bash
  CLAUDE_CONFIG_DIR=~/.claude-openrouter claude plugin install multichat@ssmm
  ```

  Вход в каждый сервер в профиле тоже нужен заново.
- **Каналы недоступны** (уведомления tg-hunter-channel): вместо них — команда `/tg-watch`,
  см. [README tg-hunter-channel](../plugins/tg-hunter-channel/README.md#если-каналы-недоступны-tg-watch).

---

## Если что-то не так

| Что видно | Что сделать |
|---|---|
| В `/mcp` сервер помечен «needs authentication» | выбрать его в `/mcp` и войти |
| Вошли не тем аккаунтом мультичата | `/mcp` → сервер → **Clear authentication**, затем войти заново (или `claude mcp logout <имя>`) |
| Инструменты в двух экземплярах | сервер подключён дважды: плагином, вручную или коннектором claude.ai — оставьте один способ. `tg-hunter` есть и в `multichat`, и в `tg-hunter-channel` |
| Сервер из `.mcp.json` «Pending approval» | открыть сессию в папке репозитория и подтвердить серверы |
| Серверы не запускаются в папке | отметить папку доверенной при первом запуске `claude` в ней |
| Сервер добавлен в терминале, а в Desktop его нет | открыть в Desktop новую сессию: старая настройки не перечитывает |
| Коннектор claude.ai не виден в Claude Code | `/status`: вход должен быть аккаунтом claude.ai, а не ключом API или шлюзом |
| `tg-hunter` отвечает «Нет активной Telegram-сессии» | авторизовать Telegram в мини-приложении tg-boss (раздел подключения userbot), затем повторить |
