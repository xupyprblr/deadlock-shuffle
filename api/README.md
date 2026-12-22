# RANDOMLOCK API: вход через Steam, статистика игрока, ивенты

Cloudflare Worker + база D1 (бесплатный тариф). Отдельно от счётчика посещаемости (`stats/`): здесь личные данные.
Сейчас работает **только для dev**: сайт обращается к серверу при `IS_DEV` или на localhost (`apiOn` в `public/js/account.js`),
а сервер возвращает после входа только на `/dev/` и localhost (`safeBack` в `worker.js`).

| Файл | Что |
|---|---|
| `worker.js` | маршруты, вход, сессии, забор сборки, статистика, ивент, сводка для админки |
| `steam.js` | Steam OpenID 2.0: ссылка на вход и проверка ответа |
| `deadlock.js` | Deadlock API: история матчей, покупки в матчах, ник и аватар |
| `sync.js` | сверка матчей с забранными сборками, зачёт в ивент, Cron |
| `schema.sql` | таблицы D1 |
| `dev.mjs`, `memdb.mjs` | сайт и сервер локально одной командой |

Правила ивента общие с сайтом: `public/js/events/engine.js` (движок) и `public/js/events/under-the-apple.js` (конфиг).
Сопоставление сборки с матчем — `public/js/match.js`. Правки в них тоже выкатывают Worker.

## Локально

`node api/dev.mjs` → http://localhost:5173 (Node 22.13+). Вместо Steam своя страница: вводишь любой SteamID.
Матчи настоящие, из Deadlock API. База в `.wrangler/api-dev.sqlite`, удалить файл — начать с нуля. Тест: `node scripts/test-api.mjs`.

## Где развёрнуто

https://randomlock-api.randomlock.workers.dev — аккаунт Cloudflare Алекса (тот же, что у `randomlock-stats`), база D1 `randomlock-api`.
Сборка идёт из GitHub (Cloudflare → Workers → `randomlock-api` → Settings → Builds): пуш в `dev` сам выкатывает Worker.
Папка сборки `/api`, команда `npx wrangler deploy`; следит за `api/*`, `public/js/*`, `stats/worker.js`. Сборки остальных веток выключены.
Вручную: `npx wrangler deploy` из папки `api/`.

- Таблицы базы созданы из `schema.sql`. Меняешь схему — выполни новые команды сам: D1 → `randomlock-api` → Console,
  или `npx wrangler d1 execute randomlock-api --remote --file schema.sql`.
- Сводка `GET /admin/event/:id` закрыта, пока нет ключа: Settings → Variables and secrets → секрет `ADMIN_TOKEN`.
  Поставь **тот же ключ, что у счётчика** (`stats/.admin-token`): блок «Ивент» в `/admin/` ходит на оба сервера с одним ключом. Можно и из папки `api/`:
  или `npx wrangler secret put ADMIN_TOKEN`.
- Адрес сервера вписан в `API_URL` (`public/js/account.js`) и в CSP `connect-src` страниц `index.html`, `slots.html`, `my.html`, `event/index.html`, `admin/index.html`.

Ключ Steam Web API не нужен.

**Проверить на первом живом матче:** сторона финала. В конфиге Скрытый Король — `team: 0`, Праматерь — `team: 1`.

## Запросы

Ключ сессии: `Authorization: Bearer …`. Ошибка: `{ "error": "код" }`.

| Запрос | Что |
|---|---|
| `GET /auth/steam?c=&back=` → `/auth/steam/return` | вход; на сайт возвращается одноразовый код в `#steam=` |
| `POST /auth/session {code, v}` | код → ключ сессии на 60 дней |
| `POST /auth/logout` | выйти |
| `GET /me` | профиль и прогресс текущего ивента |
| `DELETE /me` | удалить все данные игрока |
| `GET /me/stats` | статистика: сборки, матчи, винрейт, герои, последние матчи |
| `POST /take` | сборку скопировали в игру |
| `POST /sync` | «Проверить матчи», не чаще раза в 5 минут |
| `GET /event/:id` | прогресс, последние матчи, счёт сторон |
| `POST /event/:id/choose` · `claim` · `feedback` | выбрать спутника · забрать награду · отзыв |
| `GET /admin/event/:id` | сводка для админки (`summary.js`): воронка, этапы, источники сборок, герои, отзывы; `Authorization: Bearer <ADMIN_TOKEN>` |

## Что хранится

`users` (SteamID, ник, аватар, даты), `takes` (забранные сборки), `matches` (итог матча и сколько куплено из сборки), `progress` (ивент),
`feedback`, `sessions` и `logins` (только хэши ключей и короткие записи входа). IP и почта не хранятся. Матчи считаются с первого входа.
`takes` и `matches` пишутся и без ивента: на них потом строятся статистика и таблица лидеров.

## Метрики ивента

Сервер считает всё, что делает вошедший игрок. Чего он не видит (зашли и не вошли, дочитали ли историю), считает общий счётчик `stats/`:
`markOnce()` в `js/account.js` шлёт каждое имя один раз с браузера: `event_visit`, `event_demo`, `signin_click`, `signin_ok`, `signin_fail`,
`event_story_end`, `event_story_skip`, `event_to_random`, `event_to_casino`. Всё вместе — блок «Ивент» в `/dev/admin/` (`js/admin-event.js`).

## Лимиты

- Бесплатный Worker: 10 мс процессора и 50 обращений к базе и сети на запрос. История матчей большая, поэтому читается потоком и обрезается.
  Если в логах (`npx wrangler tail`) появится `exceededCpu`, нужен Workers Paid ($5 в месяц).
- Cron раз в 10 минут проверяет двух игроков, у которых есть свежие сборки. Это 288 проверок в сутки: при 20 активных игроках каждого смотрим
  примерно раз в 100 минут, при 300 — раз в сутки. Быстрее — кнопка «Проверить матчи».
- Бесплатно на весь аккаунт (вместе со счётчиком): 100 тыс. запросов и 100 тыс. записей D1 в сутки. Активный игрок — это до ~50 запросов
  и ~30–60 записей (оценка до живых данных).
- Матч появляется в Deadlock API с задержкой, иногда в несколько часов. Дольше 8 дней покупки не ждём.
