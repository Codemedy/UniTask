-- UniTask server database (SQLite, STRICT tables).
-- Same model as docs/schema.sql plus accounts: every row belongs to a user and
-- every key is (user_id, id), so foreign keys can never point at another
-- user's rows. ON DELETE SET NULL is done by triggers because SQLite would also
-- null user_id inside a composite key.

CREATE TABLE IF NOT EXISTS users (
    id            TEXT PRIMARY KEY,                       -- 'usr_…'
    email         TEXT NOT NULL UNIQUE COLLATE NOCASE CHECK (length(email) <= 254),
    password_hash TEXT NOT NULL,                          -- scrypt$salt$hash
    created_at    TEXT NOT NULL
) STRICT;

CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,                          -- sha256 of the cookie value
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL                           -- unix ms
) STRICT;

CREATE TABLE IF NOT EXISTS courses (
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    id         TEXT NOT NULL CHECK (length(id) <= 32),
    name       TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
    code       TEXT CHECK (length(code) <= 20),
    teacher    TEXT CHECK (length(teacher) <= 80),
    color      TEXT NOT NULL CHECK (color GLOB '#[0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]'),
    credits    INTEGER CHECK (credits BETWEEN 0 AND 30),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, id)
) STRICT;

CREATE TABLE IF NOT EXISTS tasks (
    user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    id              TEXT NOT NULL CHECK (length(id) <= 32),
    course_id       TEXT,
    title           TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
    description     TEXT CHECK (length(description) <= 2000),
    type            TEXT NOT NULL CHECK (type IN ('assignment', 'exam', 'project', 'reading', 'other')),
    priority        TEXT NOT NULL CHECK (priority IN ('low', 'medium', 'high')),
    status          TEXT NOT NULL CHECK (status IN ('todo', 'in_progress', 'done')),
    due_date        TEXT CHECK (due_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    due_time        TEXT CHECK (due_time GLOB '[0-2][0-9]:[0-5][0-9]'),
    estimated_hours REAL CHECK (estimated_hours BETWEEN 0 AND 500),
    completed_at    TEXT,
    created_at      TEXT NOT NULL,
    updated_at      TEXT NOT NULL,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY (user_id, course_id) REFERENCES courses(user_id, id)   -- SET NULL: trigger below
) STRICT;
CREATE INDEX IF NOT EXISTS idx_tasks_course ON tasks(user_id, course_id);

CREATE TABLE IF NOT EXISTS subtasks (
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    id         TEXT NOT NULL CHECK (length(id) <= 32),
    task_id    TEXT NOT NULL,
    title      TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
    done       INTEGER NOT NULL CHECK (done IN (0, 1)),
    position   INTEGER NOT NULL CHECK (position >= 0),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY (user_id, task_id) REFERENCES tasks(user_id, id) ON DELETE CASCADE
) STRICT;
CREATE INDEX IF NOT EXISTS idx_subtasks_task ON subtasks(user_id, task_id);

CREATE TABLE IF NOT EXISTS classes (
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    id         TEXT NOT NULL CHECK (length(id) <= 32),
    course_id  TEXT NOT NULL,
    day        INTEGER NOT NULL CHECK (day BETWEEN 1 AND 7),
    start_time TEXT NOT NULL CHECK (start_time GLOB '[0-2][0-9]:[0-5][0-9]'),
    end_time   TEXT NOT NULL CHECK (end_time GLOB '[0-2][0-9]:[0-5][0-9]'),
    kind       TEXT NOT NULL CHECK (kind IN ('lecture', 'practice', 'lab', 'seminar')),
    location   TEXT CHECK (length(location) <= 60),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY (user_id, course_id) REFERENCES courses(user_id, id) ON DELETE CASCADE,
    CHECK (end_time > start_time)
) STRICT;

CREATE TABLE IF NOT EXISTS notes (
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    id         TEXT NOT NULL CHECK (length(id) <= 32),
    course_id  TEXT,
    task_id    TEXT,
    title      TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
    content    TEXT CHECK (length(content) <= 20000),
    tags       TEXT NOT NULL CHECK (json_valid(tags) AND json_type(tags) = 'array'),
    pinned     INTEGER NOT NULL CHECK (pinned IN (0, 1)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY (user_id, course_id) REFERENCES courses(user_id, id),  -- SET NULL: trigger below
    FOREIGN KEY (user_id, task_id) REFERENCES tasks(user_id, id)       -- SET NULL: trigger below
) STRICT;

CREATE TABLE IF NOT EXISTS grades (
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    id         TEXT NOT NULL CHECK (length(id) <= 32),
    course_id  TEXT NOT NULL,
    title      TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 80),
    score      REAL NOT NULL CHECK (score BETWEEN 0 AND 100),
    weight     REAL NOT NULL CHECK (weight BETWEEN 0.5 AND 100),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY (user_id, course_id) REFERENCES courses(user_id, id) ON DELETE CASCADE
) STRICT;

CREATE TABLE IF NOT EXISTS study_blocks (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    id TEXT NOT NULL CHECK (length(id) <= 32),
    task_id TEXT,
    title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
    date TEXT NOT NULL CHECK (date(date, '+0 days') IS NOT NULL AND date(date, '+0 days') = date),
    start_time TEXT NOT NULL CHECK (start_time GLOB '[0-2][0-9]:[0-5][0-9]' AND start_time < '24:00'),
    end_time TEXT NOT NULL CHECK (end_time GLOB '[0-2][0-9]:[0-5][0-9]' AND end_time < '24:00' AND end_time > start_time),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY (user_id, task_id) REFERENCES tasks(user_id, id)
) STRICT;
CREATE INDEX IF NOT EXISTS idx_study_date ON study_blocks(user_id, date, start_time);
CREATE TRIGGER IF NOT EXISTS tasks_set_null_study BEFORE DELETE ON tasks BEGIN
    UPDATE study_blocks SET task_id = NULL WHERE user_id = OLD.user_id AND task_id = OLD.id;
END;

CREATE TABLE IF NOT EXISTS focus_sessions (
    title TEXT CHECK (length(title) <= 120),
    ended_at TEXT,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    id         TEXT NOT NULL CHECK (length(id) <= 32),
    task_id    TEXT,
    course_id  TEXT,
    minutes    INTEGER NOT NULL CHECK (minutes BETWEEN 1 AND 600),
    started_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, id),
    FOREIGN KEY (user_id, task_id) REFERENCES tasks(user_id, id),      -- SET NULL: trigger below
    FOREIGN KEY (user_id, course_id) REFERENCES courses(user_id, id)   -- SET NULL: trigger below
) STRICT;

-- Audit log: polymorphic reference (entity + entity_id), intentionally without FK
CREATE TABLE IF NOT EXISTS activity (
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    id         TEXT NOT NULL CHECK (length(id) <= 32),
    entity     TEXT NOT NULL CHECK (entity IN ('courses', 'tasks', 'subtasks', 'classes', 'notes', 'studyBlocks', 'focusSessions')),
    entity_id  TEXT NOT NULL CHECK (length(entity_id) <= 32),
    action     TEXT NOT NULL CHECK (action IN ('created', 'updated', 'completed', 'reopened', 'deleted')),
    label      TEXT CHECK (length(label) <= 140),
    created_at TEXT NOT NULL,
    PRIMARY KEY (user_id, id)
) STRICT;
CREATE INDEX IF NOT EXISTS idx_activity_time ON activity(user_id, created_at DESC);

-- One settings row per user (JSON object with the keys of SCHEMA.settings.defaults)
CREATE TABLE IF NOT EXISTS settings (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    data    TEXT NOT NULL CHECK (json_valid(data) AND json_type(data) = 'object')
) STRICT;

-- ON DELETE SET NULL for the composite foreign keys
CREATE TRIGGER IF NOT EXISTS courses_set_null BEFORE DELETE ON courses BEGIN
    UPDATE tasks SET course_id = NULL WHERE user_id = OLD.user_id AND course_id = OLD.id;
    UPDATE notes SET course_id = NULL WHERE user_id = OLD.user_id AND course_id = OLD.id;
END;
CREATE TRIGGER IF NOT EXISTS tasks_set_null BEFORE DELETE ON tasks BEGIN
    UPDATE notes SET task_id = NULL WHERE user_id = OLD.user_id AND task_id = OLD.id;
END;
-- separate triggers so databases created before focus sessions existed get them too
CREATE TRIGGER IF NOT EXISTS courses_set_null_focus BEFORE DELETE ON courses BEGIN
    UPDATE focus_sessions SET course_id = NULL WHERE user_id = OLD.user_id AND course_id = OLD.id;
END;
CREATE TRIGGER IF NOT EXISTS tasks_set_null_focus BEFORE DELETE ON tasks BEGIN
    UPDATE focus_sessions SET task_id = NULL WHERE user_id = OLD.user_id AND task_id = OLD.id;
END;
