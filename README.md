# Розробка вебзастосунку для автоматизації управління та організаційної діяльності дитячого табору

> Вебзастосунок для адміністрування літнього табору: подання та розгляд заявок дітей, формування загонів і призначення вожатих, ведення розкладу заходів, новин та обліку відвідуваності.

---

## Автор

- **ПІБ**: Кушнір Марта Ігорівна
- **Група**: ФЕІ-24
- **Керівник**: асистент Галяткін Олександр Олександрович
- **Дата виконання**: 11.12.2026

---

## Загальна інформація

- **Тип проєкту**: Вебзастосунок
- **Мова програмування**: JavaScript (Node.js)
- **Фреймворки / Бібліотеки та БД**: Express, SQLite (emerald.db), HTML, CSS, Vanilla JavaScript

---

## Опис функціоналу

- Реєстрація батьків з автоматичним входом, вхід у систему, завершення сесії та розмежування прав доступу за ролями (усі, будь-яка роль, батьки, адміністратор, вожатий)
- Подання заявок на дитину, перегляд переліку дітей із фільтрацією за роллю та зміна статусу заявки
- Управління загонами (перегляд списку загонів із кількістю зарахованих та призначення або зняття вожатого) та керування вожатими
- Створення, перегляд (із фільтрацією за роллю) і видалення заходів із перевіркою конфліктів
- Перегляд відвідуваності дітей загонів вожатого за датою та відмітка присутності (upsert)
- Перегляд стрічки новин та публікація новин
- Документація функціонального тестування у файлі Додаток Б Тестові випадки.docx (33 тест-кейси)

---

## Опис основних файлів

| Файл / Каталог | Призначення |
|----------------|-------------|
| server.js | Запуск Express-сервера, маршрути REST API, авторизація та бізнес-логіка |
| database.js | Підключення до бази даних SQLite, створення та ініціалізація таблиць |
| emerald.db | Робоча база даних SQLite із даними застосунку |
| public/index.html | Основна розмітка клієнтського інтерфейсу |
| public/app.js | Клієнтська логіка взаємодії з API та відображення інтерфейсу |
| public/style.css | Стилі оформлення вебзастосунку |
| Додаток Б Тестові випадки.docx | Опис та результати виконання функціональних тест-кейсів (ТК-01 – ТК-33) |

---

## Як запустити проєкт "з нуля"

### 1. Встановлення інструментів

- Node.js та npm
- SQLite3 (опціонально, для перегляду таблиць у терміналі)

### 2. Клонування репозиторію

    git clone https://github.com/martakksh/emerald-camp-management.git
    cd emerald-camp-management

### 3. Встановлення залежностей

    npm install

### 4. Запуск сервера

    node server.js

Після запуску відкрийте застосунок у браузері за адресою, зазначеною у консолі сервера (наприклад, http://localhost:3001).

---

## Основні API маршрути

| № | Метод і шлях | Доступ | Призначення | Основні коди відповіді |
|---|--------------|--------|-------------|------------------------|
| 1 | POST /api/register | усі | Реєстрація батьків із автоматичним входом | 200, 400, 409 |
| 2 | POST /api/login | усі | Вхід у систему | 200, 401 |
| 3 | POST /api/logout | усі | Знищення сесії | 200 |
| 4 | GET /api/me | будь-яка роль | Дані поточного користувача | 200, 401 |
| 5 | GET /api/children | будь-яка роль | Перелік дітей з фільтрацією за роллю | 200, 401 |
| 6 | POST /api/children | батьки | Подання заявки на дитину | 200, 400, 401, 403 |
| 7 | PATCH /api/children/:id | адміністратор | Зміна статусу заявки | 200, 400, 401, 403, 404 |
| 8 | GET /api/squads | адміністратор | Перелік загонів із кількістю зарахованих | 200, 401, 403 |
| 9 | PATCH /api/squads/:id | адміністратор | Призначення або зняття вожатого | 200, 400, 401, 403 |
| 10 | GET /api/counselors | адміністратор | Перелік вожатих із номерами загонів | 200, 401, 403 |
| 11 | POST /api/counselors | адміністратор | Додавання вожатого | 200, 400, 401, 403, 409 |
| 12 | GET /api/events | будь-яка роль | Розклад із фільтрацією за роллю | 200, 401 |
| 13 | POST /api/events | адміністратор, вожатий | Створення заходу з перевіркою конфліктів | 200, 400, 401, 403, 409 |
| 14 | DELETE /api/events/:id | адміністратор, вожатий | Видалення заходу | 200, 401, 403, 404 |
| 15 | GET /api/attendance?date= | вожатий | Відвідуваність дітей загонів вожатого за датою | 200, 400, 401, 403 |
| 16 | POST /api/attendance | вожатий | Відмітка присутності (upsert) | 200, 400, 401, 403 |
| 17 | GET /api/news | будь-яка роль | Стрічка новин | 200, 401 |
| 18 | POST /api/news | адміністратор, вожатий | Публікація новини | 200, 400, 401, 403 |

---

## Інструкція для користувача

1. Вхід або реєстрація: увійдіть через POST /api/login або зареєструйте акаунт батька через POST /api/register.
2. Робота батьків: подавайте заявки на дітей (POST /api/children), переглядайте список дітей (GET /api/children), розклад (GET /api/events) та стрічку новин (GET /api/news).
3. Робота вожатого: переглядайте дітей та розклад, створюйте і видаляйте заходи, переглядайте відвідуваність за датою (GET /api/attendance?date=), відмічайте присутність (POST /api/attendance) та публікуйте новини (POST /api/news).
4. Робота адміністратора: змінюйте статуси заявок (PATCH /api/children/:id), переглядайте загони та призначайте або знімайте вожатих (GET /api/squads, PATCH /api/squads/:id), переглядайте і додавайте вожатих (GET /api/counselors, POST /api/counselors), керуйте заходами та публікуйте новини.

---

## Проблеми і рішення

| Проблема | Рішення |
|----------|---------|
| Помилка 401 або 403 при запитах | Перевірити наявність активної сесії та відповідність ролі користувача маршруту |
| Конфлікт (409) при реєстрації, додаванні вожатого або створенні заходу | Перевірити унікальність даних або відсутність конфлікту заходів |
| Помилка валідації (400) або не знайдено (404) | Перевірити передані параметри, дату, ідентифікатор запису та обов'язкові поля |


## Приклади / скриншоти

![Екран авторизації та форма реєстрації батьків](image.png)

Рис. 1 — Екран авторизації та форма реєстрації батьків

![Вкладка «Мої діти» (батьки)](image-1.png)

Рис. 2 — Вкладка «Мої діти» (батьки)

![Вкладка «Розклад» (батьки)](image-2.png)

Рис. 3 — Вкладка «Розклад» (батьки)

![Вкладка «Персонал» (адміністратор)](image-3.png)

Рис. 4 — Вкладка «Персонал» (адміністратор)

![Вкладка «Новини» (адміністратор)](image-4.png)

Рис. 5 — Вкладка «Новини» (адміністратор)

![Вкладка «Мій загін» (вожатий)](image-5.png)

Рис. 6 — Вкладка «Мій загін» (вожатий)

---

## Використані джерела / література

1.	 Node.js Documentation. URL: https://nodejs.org/docs/ .
2.	Express - Node.js web application framework. URL: https://expressjs.com/.
3.	SQLite Documentation. URL: https://www.sqlite.org/docs.html.
4.	Fielding R. T. Architectural Styles and the Design of Network-based Software Architectures : PhD dissertation. Irvine : University of California, 2000. URL: https://ics.uci.edu/~fielding/pubs/dissertation/top.htm.
5.	Про захист персональних даних : Закон України від 01.06.2010 № 2297-VI. Відомості Верховної Ради України. 2010. № 34. Ст. 481. URL: https://zakon.rada.gov.ua/laws/show/2297-17.
6.	OWASP Top Ten (редакція 2025). URL: https://owasp.org/www-project-top-ten/.
7.	Sandhu R. S., Coyne E. J., Feinstein H. L., Youman C. E. Role-Based Access Control Models // IEEE Computer. 1996. Vol. 29, No. 2. P. 38-47.
8.	Sommerville I. Software Engineering. 10th ed. Harlow : Pearson Education, 2015. 816 p.
9.	RFC 9110. HTTP Semantics / R. Fielding, M. Nottingham, J. Reschke (eds.). IETF, 2022. 194 p. URL: https://www.rfc-editor.org/info/rfc9110.
10.	RFC 6265. HTTP State Management Mechanism / A. Barth. IETF, 2011. URL: https://www.rfc-editor.org/info/rfc6265.
11.	Fowler M. Patterns of Enterprise Application Architecture. Boston : Addison-Wesley, 2003. 533 p.
12.	ECMA-262. ECMAScript® 2026 Language Specification. 17th ed. Geneva : Ecma International, 2026. URL: https://ecma-international.org/publications-and-standards/standards/ecma-262/.
13.	MDN Web Docs. URL: https://developer.mozilla.org/.
14.	npm: express, express-session, bcryptjs, sqlite3, nodemon. URL: https://www.npmjs.com/.
15.	OWASP Cheat Sheet Series (Password Storage, Session Management). URL: https://cheatsheetseries.owasp.org/.
16.	Date C. J. An Introduction to Database Systems. 8th ed. Boston : Pearson/Addison Wesley, 2004. 983 p.
17.	Provos N., Mazières D. A Future-Adaptable Password Scheme // Proceedings of the 1999 USENIX Annual Technical Conference, Monterey, CA, June 6-11, 1999. P. 81-92.
18.	ISO/IEC 25010:2023. Systems and software engineering - Systems and software Quality Requirements and Evaluation (SQuaRE) - Product quality model. 2nd ed. Geneva : ISO/IEC, 2023. 22 p.
19.	Nielsen J. Usability Engineering. Boston : Academic Press, 1993. 358 p.
