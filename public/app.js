// app.js — клієнтська частина: вхід, ролі, вкладки, виклики API
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => new Date().toISOString().slice(0, 10);
const fmtDate = (d) => new Date(d + 'T00:00').toLocaleDateString('uk-UA', { weekday: 'long', day: 'numeric', month: 'long' });
const STATUS = { Pending: 'В обробці', Enrolled: 'Зараховано', Rejected: 'Відхилено' };
const ROLE = { admin: 'Адміністратор', counselor: 'Вожатий', parent: 'Батьки' };
const yearsWord = (n) => (n % 10 === 1 && n % 100 !== 11 ? 'рік' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'роки' : 'років');

// [id, назва у меню, підзаголовок сторінки]
const TABS = {
  admin: [['children', 'Заявки', 'Підтверджуйте заявки батьків. Загін визначається автоматично за віком дитини.'],
          ['squads', 'Загони', 'Загони створюються автоматично: один вік — один загін.'],
          ['staff', 'Персонал', 'Додавайте вожатих і призначайте їх на загони.'],
          ['schedule', 'Розклад', 'Заходи для всього табору або окремого загону.'],
          ['news', 'Новини', 'Оголошення для батьків і персоналу.']],
  counselor: [['squad', 'Мій загін', 'Список дітей і щоденна відвідуваність.'],
              ['schedule', 'Розклад', 'Заходи табору та вашого загону.'],
              ['news', 'Новини', 'Оголошення табору.']],
  parent: [['mine', 'Мої діти', 'Подайте заявку та стежте за її статусом.'],
           ['schedule', 'Розклад', 'Заходи табору та загону вашої дитини.'],
           ['news', 'Новини', 'Новини та оголошення табору.']]
};
let me = null, tab = null, attDate = today(), toastTimer;

function toast(text, isErr) {
  const t = $('#toast');
  t.textContent = text; t.className = 'show' + (isErr ? ' err' : '');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.className = ''), 3500);
}

async function api(method, url, body) {
  const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Помилка запиту');
  return d;
}

// Виконує дію, показує результат і оновлює поточну вкладку
async function act(fn, okText) {
  try { const d = await fn(); if (okText) toast(typeof okText === 'function' ? okText(d) : okText); await show(tab); }
  catch (e) { toast(e.message, true); }
}

// ---------- вхід / вихід ----------
function showAuth() { $('#auth').hidden = false; $('#app').hidden = true; }

function enterApp(user) {
  me = user;
  $('#auth').hidden = true; $('#app').hidden = false;
  $('#who').innerHTML = `${esc(me.full_name)}<small>${ROLE[me.role]}</small>`;
  $('#tabs').innerHTML = TABS[me.role].map(([id, name]) => `<button data-tab="${id}">${name}</button>`).join('');
  show(TABS[me.role][0][0]);
}

document.querySelectorAll('.switch button').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('.switch button').forEach((x) => x.classList.toggle('on', x === b));
  $('#loginForm').hidden = b.dataset.mode !== 'login';
  $('#registerForm').hidden = b.dataset.mode !== 'register';
}));

for (const [formId, url] of [['#loginForm', '/api/login'], ['#registerForm', '/api/register']]) {
  $(formId).addEventListener('submit', async (e) => {
    e.preventDefault();
    try { enterApp(await api('POST', url, Object.fromEntries(new FormData(e.target)))); e.target.reset(); }
    catch (err) { toast(err.message, true); }
  });
}

$('#logout').addEventListener('click', async () => { await api('POST', '/api/logout'); me = null; showAuth(); });
$('#tabs').addEventListener('click', (e) => { if (e.target.dataset.tab) show(e.target.dataset.tab); });

// Функція швидкого заповнення демо-даних
function fillDemo(email, password) {
  const loginSwitch = document.querySelector('.switch button[data-mode="login"]');
  if (loginSwitch) loginSwitch.click();
  const form = document.getElementById('loginForm');
  if (form) {
    form.querySelector('input[name="email"]').value = email;
    form.querySelector('input[name="password"]').value = password;
    form.requestSubmit(); // швидкий вхід: одразу відправляємо форму, без додаткового натискання «Увійти»
  }
}

// ---------- представлення ----------
const empty = (t) => `<p class="empty">${t}</p>`;
const squadTag = (n) => (n ? `<span class="squad-tag"><i>${n}</i>Загін ${n}</span>` : '—');
const badge = (s) => `<span class="badge ${s}">${STATUS[s]}</span>`;

const views = {
  // АДМІНІСТРАТОР: заявки
  async children() {
    const kids = await api('GET', '/api/children');
    const count = (s) => kids.filter((c) => c.status === s).length;
    return `<div class="stats">
      <div class="stat warn"><b>${count('Pending')}</b><span>Нові заявки</span></div>
      <div class="stat"><b>${count('Enrolled')}</b><span>Зараховано</span></div>
      <div class="stat"><b>${new Set(kids.filter((c) => c.status === 'Enrolled').map((c) => c.squad_number)).size}</b><span>Активних загонів</span></div>
    </div>
    <div class="panel table-wrap"><h2>Усі заявки</h2>${kids.length ? `<table>
      <tr><th>Дитина</th><th>Вік</th><th>Батьки</th><th>Медичні примітки</th><th>Загін</th><th>Статус</th><th>Дії</th></tr>
      ${kids.map((c) => `<tr>
        <td><b>${esc(c.full_name)}</b></td><td>${c.age}</td><td>${esc(c.parent_name)}</td>
        <td>${c.medical_notes ? `<span class="note">${esc(c.medical_notes)}</span>` : '—'}</td>
        <td>${squadTag(c.squad_number)}</td><td>${badge(c.status)}</td>
        <td><div class="actions">${c.status === 'Pending'
          ? `<button class="small ok" data-act="enroll" data-id="${c.id}">Зарахувати</button><button class="small danger" data-act="reject" data-id="${c.id}">Відхилити</button>`
          : `<button class="small" data-act="restore" data-id="${c.id}">Повернути в обробку</button>`}</div></td>
      </tr>`).join('')}</table>` : empty('Заявок ще немає.')}</div>`;
  },

  // АДМІНІСТРАТОР: загони
  async squads() {
    const [squads, staff] = await Promise.all([api('GET', '/api/squads'), api('GET', '/api/counselors')]);
    return `<div class="panel table-wrap"><h2>Загони</h2>${squads.length ? `<table>
      <tr><th>Загін</th><th>Вік дітей</th><th>Зараховано</th><th>Вожатий</th></tr>
      ${squads.map((s) => `<tr><td>${squadTag(s.number)}</td><td>${s.age} ${yearsWord(s.age)}</td><td>${s.children_count}</td>
        <td><select data-change="counselor" data-id="${s.id}" aria-label="Вожатий загону ${s.number}">
          <option value="">— не призначено —</option>
          ${staff.map((c) => `<option value="${c.id}" ${c.full_name === s.counselor_name ? 'selected' : ''}>${esc(c.full_name)}</option>`).join('')}
        </select></td></tr>`).join('')}</table>` : empty('Загони з’являться, коли батьки подадуть перші заявки.')}</div>`;
  },

  // АДМІНІСТРАТОР: персонал
  async staff() {
    const staff = await api('GET', '/api/counselors');
    return `<div class="panel"><h2>Додати вожатого</h2>
      <form class="row" data-form="staff">
        <label>ПІБ <input name="full_name" required></label>
        <label>Email <input name="email" type="email" required></label>
        <label>Пароль <input name="password" type="password" minlength="6" required></label>
        <button class="primary">Додати</button>
      </form></div>
      <div class="panel table-wrap"><h2>Вожаті</h2>${staff.length ? `<table>
      <tr><th>ПІБ</th><th>Email</th><th>Загін</th></tr>
      ${staff.map((c) => `<tr><td><b>${esc(c.full_name)}</b></td><td>${esc(c.email)}</td><td>${c.squads ? 'Загін ' + esc(c.squads) : '—'}</td></tr>`).join('')}
      </table>` : empty('Вожатих ще немає.')}</div>`;
  },

  // ВОЖАТИЙ
  async squad() {
    const [kids, att] = await Promise.all([api('GET', '/api/children'), api('GET', '/api/attendance?date=' + attDate)]);
    const nums = [...new Set(kids.map((k) => k.squad_number))].join(', ');
    return `<div class="panel"><h2>Відвідуваність${nums ? ` · загін ${esc(nums)}` : ''}</h2>
      <label style="max-width:220px">Дата <input type="date" value="${attDate}" data-change="attdate"></label>
      ${att.length ? `<div class="table-wrap"><table><tr><th>Дитина</th><th>Примітки</th><th>Присутня</th></tr>
      ${att.map((a) => `<tr><td><b>${esc(a.full_name)}</b></td><td>${a.medical_notes ? `<span class="note">${esc(a.medical_notes)}</span>` : '—'}</td>
        <td><input type="checkbox" data-change="present" data-id="${a.child_id}" ${a.present ? 'checked' : ''} aria-label="Присутність: ${esc(a.full_name)}"></td></tr>`).join('')}
      </table></div>` : empty('До вашого загону ще не зараховано жодної дитини.')}</div>
      <div class="panel"><h2>Діти загону (${kids.length})</h2>${kids.length ? `<div class="table-wrap"><table>
      <tr><th>Дитина</th><th>Вік</th><th>Батьки</th></tr>
      ${kids.map((c) => `<tr><td><b>${esc(c.full_name)}</b></td><td>${c.age}</td><td>${esc(c.parent_name)}</td></tr>`).join('')}
      </table></div>` : empty('Список порожній.')}</div>`;
  },

  // БАТЬКИ
  async mine() {
    const kids = await api('GET', '/api/children');
    return `<div class="panel"><h2>Нова заявка</h2><p class="muted hint">Загін буде визначено автоматично за віком дитини.</p>
      <form class="row" data-form="child">
        <label>ПІБ дитини <input name="full_name" required></label>
        <label style="flex-basis:90px">Вік <input name="age" type="number" min="6" max="17" required></label>
        <label>Алергії та медичні примітки <input name="medical_notes"></label>
        <button class="primary">Надіслати заявку</button>
      </form></div>
      <div class="panel"><h2>Мої діти</h2>${kids.length ? kids.map((c) => `<div class="kid">
        <div class="grow"><b>${esc(c.full_name)}</b> · ${c.age} ${yearsWord(c.age)}<br>
          <span class="muted">${c.status === 'Enrolled' ? `Вожатий: ${esc(c.counselor_name) || 'ще не призначено'}` : c.status === 'Pending' ? 'Очікує підтвердження адміністратора' : 'Заявку відхилено'}</span></div>
        ${c.status === 'Enrolled' ? squadTag(c.squad_number) : ''}${badge(c.status)}</div>`).join('') : empty('Ви ще не подавали заявок.')}</div>`;
  },

  // РОЗКЛАД
  async schedule() {
    const reqs = [api('GET', '/api/events')];
    if (me.role === 'admin') reqs.push(api('GET', '/api/squads'));
    const [events, squads = []] = await Promise.all(reqs);
    const canEdit = me.role !== 'parent';
    const form = canEdit ? `<div class="panel"><h2>Новий захід</h2>
      <form class="row" data-form="event">
        <label style="flex-basis:220px">Назва <input name="title" required></label>
        <label>Дата <input name="date" type="date" value="${today()}" required></label>
        <label style="flex-basis:110px">Початок <input name="start_time" type="time" required></label>
        <label style="flex-basis:110px">Кінець <input name="end_time" type="time" required></label>
        ${me.role === 'admin' ? `<label>Для кого <select name="squad_id"><option value="">Весь табір</option>${squads.map((s) => `<option value="${s.id}">Загін ${s.number} (${s.age} ${yearsWord(s.age)})</option>`).join('')}</select></label>` : ''}
        <button class="primary">Додати</button>
      </form></div>` : '';
    let html = '', last = '';
    for (const e of events) {
      if (e.date !== last) { html += `<div class="day">${fmtDate(e.date)}</div>`; last = e.date; }
      html += `<div class="event"><time>${e.start_time}–${e.end_time}</time>
        <span class="grow">${esc(e.title)} <span class="muted">· ${e.squad_number ? 'загін ' + e.squad_number : 'весь табір'}</span></span>
        ${canEdit && (me.role === 'admin' || e.created_by === me.id) ? `<button class="small danger" data-act="delevent" data-id="${e.id}">Видалити</button>` : ''}</div>`;
    }
    return form + `<div class="panel"><h2>Розклад</h2>${html || empty('Заходів поки немає.')}</div>`;
  },

  // НОВИНИ
  async news() {
    const news = await api('GET', '/api/news');
    const form = me.role !== 'parent' ? `<div class="panel"><h2>Нова публікація</h2>
      <form data-form="news"><label>Заголовок <input name="title" required></label>
      <label>Текст <textarea name="body" required></textarea></label>
      <button class="primary">Опублікувати</button></form></div>` : '';
    return form + `<div class="panel"><h2>Стрічка новин</h2>${news.length ? news.map((n) => `<div class="news-item">
      <h3>${esc(n.title)}</h3><p>${esc(n.body)}</p>
      <span class="muted">${esc(n.author)} · ${esc(n.created_at.slice(0, 16))}</span></div>`).join('') : empty('Новин поки немає.')}</div>`;
  }
};

async function show(id) {
  tab = id;
  const [, name, sub] = TABS[me.role].find((t) => t[0] === id);
  $('#pageTitle').textContent = name; $('#pageSub').textContent = sub;
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === id));
  try { $('#content').innerHTML = await views[id](); }
  catch (e) { if (/увійти/.test(e.message)) return showAuth(); $('#content').innerHTML = empty(esc(e.message)); }
}

// ---------- обробка подій ----------
const forms = {
  staff: (d) => api('POST', '/api/counselors', d),
  child: (d) => api('POST', '/api/children', d),
  event: (d) => api('POST', '/api/events', d),
  news: (d) => api('POST', '/api/news', d)
};
const FORM_OK = { staff: 'Вожатого додано', child: 'Заявку надіслано. Загін визначено за віком', event: 'Захід додано', news: 'Опубліковано' };

$('#content').addEventListener('submit', (e) => {
  const f = e.target.dataset.form;
  if (!f) return;
  e.preventDefault();
  act(() => forms[f](Object.fromEntries(new FormData(e.target))), FORM_OK[f]);
});

$('#content').addEventListener('click', (e) => {
  const { act: a, id } = e.target.dataset;
  if (!a) return;
  const setStatus = (status, text) => act(() => api('PATCH', `/api/children/${id}`, { status }), text);
  if (a === 'enroll') setStatus('Enrolled', 'Дитину зараховано');
  if (a === 'reject') setStatus('Rejected', 'Заявку відхилено');
  if (a === 'restore') setStatus('Pending', 'Заявку повернуто в обробку');
  if (a === 'delevent' && confirm('Видалити захід?')) act(() => api('DELETE', `/api/events/${id}`), 'Захід видалено');
});

$('#content').addEventListener('change', (e) => {
  const { change, id } = e.target.dataset;
  if (!change) return;
  if (change === 'counselor') act(() => api('PATCH', `/api/squads/${id}`, { counselor_id: e.target.value }), 'Вожатого призначено');
  if (change === 'present') act(() => api('POST', '/api/attendance', { child_id: +id, date: attDate, present: e.target.checked }), 'Відмітку збережено');
  if (change === 'attdate') { attDate = e.target.value || today(); show('squad'); }
});

// ---------- старт ----------
api('GET', '/api/me').then(enterApp).catch(showAuth);