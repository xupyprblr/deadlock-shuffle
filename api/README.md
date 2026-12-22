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
Сопоставление сборки с матчем — `public/js/match.js`. После правок в них Worker надо выкатить заново.

## Локально

`node api/dev.mjs` → http://localhost:5173 (Node 22.13+). Вместо Steam своя страница: вводишь любой SteamID.
Матчи настоящие, из Deadlock API. База в `.wrangler/api-dev.sqlite`, удалить файл — начать с нуля. Тест: `node scripts/test-api.mjs`.

## Развёртывание (один раз)

Тот же аккаунт Cloudflare, где `randomlock-stats`. Команды из папки `api/`:

1. `npx wrangler login`
2. `npx wrangler d1 create randomlock-api` — вписать `database_id` в `wrangler.toml`.
3. `npx wrangler d1 execute randomlock-api --remote --file schema.sql`
4. `npx wrangler deploy` — адрес должен выйти `https://randomlock-api.randomlock.workers.dev`. Если другой, поправить `API_URL`
   в `public/js/account.js` и CSP `connect-src` в `index.html`, `slots.html`, `my.html`, `event/index.html`.
5. `npx wrangler secret put ADMIN_TOKEN` — длинная случайная строка, в git не класть. Без неё закрыта только сводка.
6. Проверить: войти на https://randomlock.com/dev/event/, забрать сборку, увидеть «Сборка записана». Закоммитить `wrangler.toml`: id базы не секрет.

Ключ Steam Web API не нужен. Обновить после правок: `npx wrangler deploy`.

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
| `GET /admin/event/:id` | участники, выборы, отзывы; `Authorization: Bearer <ADMIN_TOKEN>` |

## Что хранится

`users` (SteamID, ник, аватар, даты), `takes` (забранные сборки), `matches` (итог матча и сколько куплено из сборки), `progress` (ивент),
`feedback`, `sessions` и `logins` (только хэши ключей и короткие записи входа). IP и почта не хранятся. Матчи считаются с первого входа.
`takes` и `matches` пишутся и без ивента: на них потом строятся статистика и таблица лидеров.

## Лимиты

- Бесплатный Worker: 10 мс процессора и 50 обращений к базе и сети на запрос. История матчей большая, поэтому читается потоком и обрезается.
  Если в логах (`npx wrangler tail`) появится `exceededCpu`, нужен Workers Paid ($5 в месяц).
- Cron раз в 10 минут проверяет двух игроков, у которых есть свежие сборки. На 10–20 тестеров хватает; остальным помогает кнопка.
- Матч появляется в Deadlock API с задержкой, иногда в несколько часов. Дольше 8 дней покупки не ждём.
