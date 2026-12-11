// server.js — вебсервер, авторизація, розмежування ролей (RBAC) та API
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const { run, all, get, init } = require('./database');

const app = express();
const PORT = 3001; 

app.use(express.json());
app.use(session({
  secret: 'camp-course-secret-change-me',
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, maxAge: 24 * 60 * 60 * 1000 }
}));
app.use(express.static('public'));

// ---------- допоміжні функції ----------
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);

// Middleware: вхід обов'язковий, за потреби — лише певні ролі
const auth = (...roles) => (req, res, next) => {
  if (!req.session.user) return res.status(401).json({ error: 'Потрібно увійти в систему' });
  if (roles.length && !roles.includes(req.session.user.role))
    return res.status(403).json({ error: 'Недостатньо прав для цієї дії' });
  next();
};

const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
const isTime = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s || '');
const clean = (s) => String(s ?? '').trim();

// Ідентифікатори загонів вожатого
async function counselorSquadIds(userId) {
  const rows = await all('SELECT id FROM squads WHERE counselor_id = ?', [userId]);
  return rows.map((r) => r.id);
}

// Загін визначається за віком: один вік = один загін. Якщо загону для цього віку ще немає, він створюється
// автоматично з наступним порядковим номером (1, 2, 3 ...)
async function squadForAge(age) {
  const found = await get('SELECT id FROM squads WHERE age = ?', [age]);
  if (found) return found.id;
  const { m } = await get('SELECT COALESCE(MAX(number), 0) AS m FROM squads');
  const shift = await get('SELECT id FROM shifts ORDER BY id LIMIT 1');
  const r = await run('INSERT INTO squads (number,age,shift_id) VALUES (?,?,?)', [m + 1, age, shift ? shift.id : null]);
  return r.id;
}

// Перевірка конфліктів часу в розкладі
async function findConflict({ date, start, end, squad_id }) {
  let sql = `SELECT title, start_time, end_time FROM events
             WHERE date = ? AND start_time < ? AND end_time > ?`;
  const params = [date, end, start];
  if (squad_id) { sql += ' AND (squad_id IS NULL OR squad_id = ?)'; params.push(squad_id); }
  return get(sql, params);
}

// ---------- авторизація ----------
app.post('/api/register', wrap(async (req, res) => {
  const full_name = clean(req.body.full_name);
  const email = clean(req.body.email).toLowerCase();
  const password = String(req.body.password || '');
  if (full_name.length < 2) return res.status(400).json({ error: 'Вкажіть ПІБ' });
  if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'Некоректний email' });
  if (password.length < 6) return res.status(400).json({ error: 'Пароль має містити щонайменше 6 символів' });
  if (await get('SELECT id FROM users WHERE email = ?', [email]))
    return res.status(409).json({ error: 'Користувач із таким email уже існує' });

  const r = await run('INSERT INTO users (full_name,email,password_hash,role) VALUES (?,?,?,?)',
    [full_name, email, bcrypt.hashSync(password, 10), 'parent']);
  req.session.user = { id: r.id, full_name, role: 'parent' };
  res.json(req.session.user);
}));

app.post('/api/login', wrap(async (req, res) => {
  const email = clean(req.body.email).toLowerCase();
  const user = await get('SELECT * FROM users WHERE email = ?', [email]);
  if (!user || !bcrypt.compareSync(String(req.body.password || ''), user.password_hash))
    return res.status(401).json({ error: 'Невірний email або пароль' });
  req.session.user = { id: user.id, full_name: user.full_name, role: user.role };
  res.json(req.session.user);
}));

app.post('/api/logout', (req, res) => req.session.destroy(() => res.json({ ok: true })));

app.get('/api/me', auth(), (req, res) => res.json(req.session.user));

// ---------- діти ----------
app.get('/api/children', auth(), wrap(async (req, res) => {
  const u = req.session.user;
  let where = '', params = [];
  if (u.role === 'parent') { where = 'WHERE c.parent_id = ?'; params = [u.id]; }
  if (u.role === 'counselor') {
    const ids = await counselorSquadIds(u.id);
    if (!ids.length) return res.json([]);
    where = `WHERE c.status = 'Enrolled' AND c.squad_id IN (${ids.map(() => '?').join(',')})`; params = ids;
  }
  const rows = await all(`
    SELECT c.*, s.number AS squad_number, p.full_name AS parent_name, co.full_name AS counselor_name
    FROM children c
    LEFT JOIN squads s ON s.id = c.squad_id
    LEFT JOIN users p ON p.id = c.parent_id
    LEFT JOIN users co ON co.id = s.counselor_id
    ${where} ORDER BY c.full_name`, params);
  res.json(rows);
}));

app.post('/api/children', auth('parent'), wrap(async (req, res) => {
  const full_name = clean(req.body.full_name);
  const age = parseInt(req.body.age, 10);
  if (full_name.length < 2) return res.status(400).json({ error: 'Вкажіть ПІБ дитини' });
  if (!(age >= 6 && age <= 17)) return res.status(400).json({ error: 'Вік дитини має бути від 6 до 17 років' });
  const squad_id = await squadForAge(age); // загін визначається автоматично за віком
  const r = await run('INSERT INTO children (full_name,age,medical_notes,parent_id,squad_id) VALUES (?,?,?,?,?)',
    [full_name, age, clean(req.body.medical_notes), req.session.user.id, squad_id]);
  res.json({ id: r.id });
}));

// Адміністратор: зарахування, відхилення або повернення заявки в обробку
app.patch('/api/children/:id', auth('admin'), wrap(async (req, res) => {
  const { status } = req.body;
  if (!['Pending', 'Enrolled', 'Rejected'].includes(status)) return res.status(400).json({ error: 'Некоректний статус' });
  const r = await run('UPDATE children SET status = ? WHERE id = ?', [status, +req.params.id]);
  if (!r.changes) return res.status(404).json({ error: 'Дитину не знайдено' });
  res.json({ ok: true });
}));

// ---------- загони ----------
app.get('/api/squads', auth('admin'), wrap(async (req, res) => {
  res.json(await all(`
    SELECT s.*, u.full_name AS counselor_name,
      (SELECT COUNT(*) FROM children WHERE squad_id = s.id AND status = 'Enrolled') AS children_count
    FROM squads s LEFT JOIN users u ON u.id = s.counselor_id ORDER BY s.number`));
}));

app.patch('/api/squads/:id', auth('admin'), wrap(async (req, res) => {
  const counselor_id = req.body.counselor_id ? +req.body.counselor_id : null;
  if (counselor_id && !(await get(`SELECT id FROM users WHERE id = ? AND role = 'counselor'`, [counselor_id])))
    return res.status(400).json({ error: 'Вожатого не знайдено' });
  await run('UPDATE squads SET counselor_id = ? WHERE id = ?', [counselor_id, +req.params.id]);
  res.json({ ok: true });
}));

// ---------- персонал ----------
app.get('/api/counselors', auth('admin'), wrap(async (req, res) => {
  res.json(await all(`SELECT u.id, u.full_name, u.email,
    (SELECT GROUP_CONCAT(number, ', ') FROM squads WHERE counselor_id = u.id) AS squads
    FROM users u WHERE u.role = 'counselor' ORDER BY u.full_name`));
}));

app.post('/api/counselors', auth('admin'), wrap(async (req, res) => {
  const full_name = clean(req.body.full_name);
  const email = clean(req.body.email).toLowerCase();
  const password = String(req.body.password || '');
  if (full_name.length < 2 || !/^\S+@\S+\.\S+$/.test(email) || password.length < 6)
    return res.status(400).json({ error: 'Перевірте ПІБ, email та пароль (від 6 символів)' });
  if (await get('SELECT id FROM users WHERE email = ?', [email]))
    return res.status(409).json({ error: 'Користувач із таким email уже існує' });
  await run('INSERT INTO users (full_name,email,password_hash,role) VALUES (?,?,?,?)',
    [full_name, email, bcrypt.hashSync(password, 10), 'counselor']);
  res.json({ ok: true });
}));

// ---------- розклад ----------
app.get('/api/events', auth(), wrap(async (req, res) => {
  const u = req.session.user;
  let where = '', params = [];
  if (u.role !== 'admin') {
    const ids = u.role === 'counselor'
      ? await counselorSquadIds(u.id)
      : (await all(`SELECT DISTINCT squad_id FROM children WHERE parent_id = ? AND squad_id IS NOT NULL AND status = 'Enrolled'`, [u.id])).map((r) => r.squad_id);
    where = ids.length
      ? `WHERE e.squad_id IS NULL OR e.squad_id IN (${ids.map(() => '?').join(',')})`
      : 'WHERE e.squad_id IS NULL';
    params = ids;
  }
  res.json(await all(`SELECT e.*, s.number AS squad_number FROM events e
    LEFT JOIN squads s ON s.id = e.squad_id ${where}
    ORDER BY e.date, e.start_time`, params));
}));

app.post('/api/events', auth('admin', 'counselor'), wrap(async (req, res) => {
  const u = req.session.user;
  const title = clean(req.body.title), date = req.body.date;
  const start = req.body.start_time, end = req.body.end_time;
  if (!title) return res.status(400).json({ error: 'Вкажіть назву заходу' });
  if (!isDate(date) || !isTime(start) || !isTime(end)) return res.status(400).json({ error: 'Перевірте дату та час' });
  if (start >= end) return res.status(400).json({ error: 'Час початку має бути раніше за час завершення' });

  let squad_id = req.body.squad_id ? +req.body.squad_id : null;
  if (u.role === 'counselor') {
    const ids = await counselorSquadIds(u.id);
    if (!ids.length) return res.status(400).json({ error: 'Вас ще не призначено до жодного загону' });
    squad_id = ids[0];
  }
  const conflict = await findConflict({ date, start, end, squad_id });
  if (conflict) return res.status(409).json({
    error: `Конфлікт часу із заходом «${conflict.title}» (${conflict.start_time}–${conflict.end_time})` });

  const r = await run(`INSERT INTO events (title,date,start_time,end_time,squad_id,created_by) VALUES (?,?,?,?,?,?)`,
    [title, date, start, end, squad_id, u.id]);
  res.json({ id: r.id });
}));

app.delete('/api/events/:id', auth('admin', 'counselor'), wrap(async (req, res) => {
  const u = req.session.user;
  const ev = await get('SELECT * FROM events WHERE id = ?', [+req.params.id]);
  if (!ev) return res.status(404).json({ error: 'Захід не знайдено' });
  if (u.role !== 'admin' && ev.created_by !== u.id) return res.status(403).json({ error: 'Можна видаляти лише власні заходи' });
  await run('DELETE FROM events WHERE id = ?', [ev.id]);
  res.json({ ok: true });
}));

// ---------- відвідуваність ----------
app.get('/api/attendance', auth('counselor'), wrap(async (req, res) => {
  const date = req.query.date;
  if (!isDate(date)) return res.status(400).json({ error: 'Некоректна дата' });
  const ids = await counselorSquadIds(req.session.user.id);
  if (!ids.length) return res.json([]);
  res.json(await all(`
    SELECT c.id AS child_id, c.full_name, c.medical_notes, a.present
    FROM children c LEFT JOIN attendance a ON a.child_id = c.id AND a.date = ?
    WHERE c.status = 'Enrolled' AND c.squad_id IN (${ids.map(() => '?').join(',')})
    ORDER BY c.full_name`, [date, ...ids]));
}));

app.post('/api/attendance', auth('counselor'), wrap(async (req, res) => {
  const { child_id, date, present } = req.body;
  if (!isDate(date)) return res.status(400).json({ error: 'Некоректна дата' });
  const ids = await counselorSquadIds(req.session.user.id);
  const child = await get('SELECT squad_id FROM children WHERE id = ?', [+child_id]);
  if (!child || !ids.includes(child.squad_id)) return res.status(403).json({ error: 'Ця дитина не з вашого загону' });
  await run(`INSERT INTO attendance (child_id,date,present) VALUES (?,?,?)
             ON CONFLICT(child_id,date) DO UPDATE SET present = excluded.present`,
    [+child_id, date, present ? 1 : 0]);
  res.json({ ok: true });
}));

// ---------- новини ----------
app.get('/api/news', auth(), wrap(async (req, res) => {
  res.json(await all(`SELECT n.*, u.full_name AS author FROM news n
    JOIN users u ON u.id = n.author_id ORDER BY n.id DESC`));
}));

app.post('/api/news', auth('admin', 'counselor'), wrap(async (req, res) => {
  const title = clean(req.body.title), body = clean(req.body.body);
  if (!title || !body) return res.status(400).json({ error: 'Заповніть заголовок і текст' });
  await run('INSERT INTO news (title,body,author_id) VALUES (?,?,?)', [title, body, req.session.user.id]);
  res.json({ ok: true });
}));

// ---------- обробка помилок і запуск ----------
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Внутрішня помилка сервера' });
});

init().then(() => {
  app.listen(PORT, () => console.log(`Сервер табору запущено на http://localhost:${PORT}`));
}).catch((e) => { console.error('Помилка запуску:', e); process.exit(1); });