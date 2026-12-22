-- База RANDOMLOCK API (Cloudflare D1): вход через Steam, забранные сборки, матчи и прогресс ивентов.
-- Время везде в миллисекундах UTC. Развёртывание — api/README.md.

CREATE TABLE IF NOT EXISTS users (
  account_id INTEGER PRIMARY KEY,        -- SteamID3 (SteamID64 − 76561197960265728)
  nick TEXT,
  avatar TEXT,
  created_at INTEGER NOT NULL,           -- первый вход: с этого момента копим статистику
  seen_at INTEGER NOT NULL,
  synced_at INTEGER NOT NULL DEFAULT 0,  -- последняя удачная проверка матчей
  try_at INTEGER NOT NULL DEFAULT 0,     -- последняя попытка (по ней лимит частоты и очередь Cron)
  banned INTEGER NOT NULL DEFAULT 0
);

-- Сессии: у игрока в браузере случайный ключ, здесь только его sha256.
CREATE TABLE IF NOT EXISTS sessions (
  h TEXT PRIMARY KEY,
  account_id INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_account ON sessions (account_id);

-- Незаконченные входы (живут 10 минут). challenge — sha256 секрета, который остался в браузере игрока.
CREATE TABLE IF NOT EXISTS logins (
  id TEXT PRIMARY KEY,
  challenge TEXT NOT NULL,
  back TEXT NOT NULL,
  account_id INTEGER,
  code_h TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS logins_code ON logins (code_h);

-- Заборы: какую сборку и когда игрок унёс в игру (время — по часам сервера).
CREATE TABLE IF NOT EXISTS takes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL,
  hero_id INTEGER NOT NULL,
  items TEXT NOT NULL,                   -- JSON: id предметов по порядку покупки
  skills TEXT NOT NULL DEFAULT '[]',     -- JSON: порядок прокачки, индексы умений 0..3
  source TEXT NOT NULL,                  -- random | team | casino
  mode TEXT,                             -- режим крутки (curve / pseudo / chaos) или slot / box в казино
  invest TEXT,
  build_id INTEGER,                      -- сборка игрока из казино
  k TEXT NOT NULL,                       -- герой + предметы: одинаковые сборки считаем за одну
  taken_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS takes_account ON takes (account_id, taken_at);
CREATE INDEX IF NOT EXISTS takes_time ON takes (taken_at);

-- Матчи игрока с момента первого входа. take_id — сборка с сайта, с которой он мог играть.
CREATE TABLE IF NOT EXISTS matches (
  account_id INTEGER NOT NULL,
  match_id INTEGER NOT NULL,
  hero_id INTEGER NOT NULL,
  team INTEGER NOT NULL,
  started_at INTEGER NOT NULL,
  duration INTEGER NOT NULL DEFAULT 0,   -- секунды
  win INTEGER NOT NULL,
  kills INTEGER NOT NULL DEFAULT 0,
  deaths INTEGER NOT NULL DEFAULT 0,
  assists INTEGER NOT NULL DEFAULT 0,
  souls INTEGER NOT NULL DEFAULT 0,
  state TEXT NOT NULL,                   -- own: без сборки с сайта · wait: ждём покупки из API · done: сверено · lost: покупок так и нет
  take_id INTEGER,
  hit INTEGER,                           -- сколько предметов сборки куплено
  total INTEGER,
  counted INTEGER NOT NULL DEFAULT 0,    -- 1 — сыграна сборка с сайта
  full INTEGER NOT NULL DEFAULT 0,       -- 1 — затар собран целиком
  order_pct INTEGER,                     -- порядок покупки, %
  skills_same INTEGER,                   -- совпавших шагов прокачки
  PRIMARY KEY (account_id, match_id)
);
CREATE INDEX IF NOT EXISTS matches_time ON matches (account_id, started_at);

-- Прогресс ивента: state — JSON движка (public/js/events/engine.js), остальные столбцы — выжимка для сводок.
CREATE TABLE IF NOT EXISTS progress (
  account_id INTEGER NOT NULL,
  event_id TEXT NOT NULL,
  state TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,       -- пройдено этапов
  points INTEGER NOT NULL DEFAULT 0,     -- очки за этапы, без бонуса за сборки
  side TEXT,
  rev INTEGER NOT NULL DEFAULT 1,        -- защита от одновременной записи
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (account_id, event_id)
);
CREATE INDEX IF NOT EXISTS progress_event ON progress (event_id);

-- Отзывы тестеров после этапов (stage 0 — об ивенте целиком).
CREATE TABLE IF NOT EXISTS feedback (
  account_id INTEGER NOT NULL,
  event_id TEXT NOT NULL,
  stage INTEGER NOT NULL,
  rating INTEGER NOT NULL,
  text TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  PRIMARY KEY (account_id, event_id, stage)
);
