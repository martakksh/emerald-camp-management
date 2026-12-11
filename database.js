// database.js — підключення до SQLite, схема БД і початкові дані
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');

const db = new sqlite3.Database('./emerald.db');

// Обгортки, щоб працювати з async/await
const run = (sql, p = []) => new Promise((res, rej) =>
  db.run(sql, p, function (e) { e ? rej(e) : res({ id: this.lastID, changes: this.changes }); }));
const all = (sql, p = []) => new Promise((res, rej) =>
  db.all(sql, p, (e, rows) => (e ? rej(e) : res(rows))));
const get = (sql, p = []) => new Promise((res, rej) =>
  db.get(sql, p, (e, row) => (e ? rej(e) : res(row))));

async function init() {
  await run('PRAGMA foreign_keys = ON');

  await run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('admin','counselor','parent'))
  )`);

  await run(`CREATE TABLE IF NOT EXISTS shifts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL
  )`);

  await run(`CREATE TABLE IF NOT EXISTS squads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    number INTEGER UNIQUE NOT NULL,
    age INTEGER UNIQUE NOT NULL,
    shift_id INTEGER,
    counselor_id INTEGER,
    FOREIGN KEY(shift_id) REFERENCES shifts(id),
    FOREIGN KEY(counselor_id) REFERENCES users(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS children (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    age INTEGER NOT NULL,
    medical_notes TEXT DEFAULT '',
    parent_id INTEGER NOT NULL,
    squad_id INTEGER,
    status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending','Enrolled','Rejected')),
    FOREIGN KEY(parent_id) REFERENCES users(id),
    FOREIGN KEY(squad_id) REFERENCES squads(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    date TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    squad_id INTEGER,
    created_by INTEGER NOT NULL,
    FOREIGN KEY(squad_id) REFERENCES squads(id),
    FOREIGN KEY(created_by) REFERENCES users(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS attendance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    child_id INTEGER NOT NULL,
    date TEXT NOT NULL,
    present INTEGER NOT NULL,
    UNIQUE(child_id, date),
    FOREIGN KEY(child_id) REFERENCES children(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS news (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    author_id INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY(author_id) REFERENCES users(id)
  )`);

  await seed();
  console.log('Базу даних успішно ініціалізовано!');
}

// Демонстраційні дані (лише якщо база порожня)
async function seed() {
  const { n } = await get('SELECT COUNT(*) AS n FROM users');
  if (n > 0) return;

  const hash = (p) => bcrypt.hashSync(p, 10);
  const admin = await run(`INSERT INTO users (full_name,email,password_hash,role) VALUES (?,?,?,?)`,
    ['Олена Адміністратор', 'admin@camp.ua', hash('admin123'), 'admin']);
  const c1 = await run(`INSERT INTO users (full_name,email,password_hash,role) VALUES (?,?,?,?)`,
    ['Андрій Вожатий', 'counselor@camp.ua', hash('counselor123'), 'counselor']);
  const parent = await run(`INSERT INTO users (full_name,email,password_hash,role) VALUES (?,?,?,?)`,
    ['Ірина Петренко', 'parent@camp.ua', hash('parent123'), 'parent']);

  const shift = await run(`INSERT INTO shifts (name,start_date,end_date) VALUES (?,?,?)`,
    ['Літня зміна №1', '2026-06-15', '2026-06-28']);

  // Загін = номер + вік. Нові загони створюються автоматично (див. squadForAge у server.js)
  const s1 = await run(`INSERT INTO squads (number,age,shift_id,counselor_id) VALUES (?,?,?,?)`, [1, 8, shift.id, c1.id]);
  const s2 = await run(`INSERT INTO squads (number,age,shift_id) VALUES (?,?,?)`, [2, 11, shift.id]);

  await run(`INSERT INTO children (full_name,age,medical_notes,parent_id,squad_id,status) VALUES (?,?,?,?,?,?)`,
    ['Максим Петренко', 8, 'Алергія на цитруси', parent.id, s1.id, 'Enrolled']);
  await run(`INSERT INTO children (full_name,age,parent_id,squad_id) VALUES (?,?,?,?)`,
    ['Соня Петренко', 11, parent.id, s2.id]);

  await run(`INSERT INTO events (title,date,start_time,end_time,squad_id,created_by) VALUES (?,?,?,?,?,?)`,
    ['Сніданок', '2026-06-16', '08:30', '09:00', null, admin.id]);
  await run(`INSERT INTO events (title,date,start_time,end_time,squad_id,created_by) VALUES (?,?,?,?,?,?)`,
    ['Загальний збір', '2026-06-16', '09:30', '10:00', null, admin.id]);
  await run(`INSERT INTO news (title,body,author_id) VALUES (?,?,?)`,
    ['Ласкаво просимо!', 'Перша зміна розпочинається 15 червня. Слідкуйте за розкладом у кабінеті.', admin.id]);
}

module.exports = { db, run, all, get, init };