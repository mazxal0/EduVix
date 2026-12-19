# API EduVix

Базовый путь /api. Формат JSON, кроме загрузки media. Авторизация через cookie vektor_session. Стандартные ошибки содержат поле error. 400 означает ошибку полей, 401 требует входа, 402 сообщает об истечении доступа, 403 ограничивает роль, 404 скрывает чужой объект, 409 обозначает конфликт.

## Журнал преподавателя

GET /teacher/studio возвращает settings, active, pupils, lessons, ledger. GET /teacher/access возвращает только настройки и доступ. POST /teacher/studio принимает команду с revision из settings, ключом key от 12 до 90 букв, цифр, дефисов или подчёркиваний и действием action. Используйте UUID. При обрыве повторите идентичное тело с тем же ключом. Для нового действия нужен новый ключ. При конфликте версии перечитайте журнал. Владелец определяется по сессии.

| action | Параметры |
|---|---|
| onboard, settings | subject, rate, duration, zone, size, dayStart, dayEnd, step (15, 30, 60) |
| pupil | name, subject, rate, duration, info, необязательный id, archived, future для смены будущих тарифов |
| lesson | pupil, starts в локальном формате YYYY-MM-DDTHH:mm, price, duration, subject, repeat от 1 до 104 при создании, info. Для обновления id и scope one, future или all |
| finish | id, info, paid и method для новой оплаты |
| cancel | id, scope, state из cancelled, student_cancelled, missed |
| payment | pupil, amount, kind из payment, refund, credit, debit. method из cash, card, transfer, sbp, other. Для корректировки обязателен note |

Цена и сумма задаются целым числом копеек. Поле info содержит строки. Длительность от 5 до 720 минут. Ответ содержит revision, при создании ученика id, при сохранении серии ids.

## Приглашения учеников

- POST /teacher/pupils/:id/invite выпускает для активной свободной карточки одноразовый токен на 7 дней. Ответ 201 содержит token и expires. Повторный выпуск заменяет предыдущую ссылку. DELETE по тому же пути отзывает приглашение и возвращает 204. Чужая карточка даёт 404, архивная или занятая 409.
- GET /teacher/studio включает в pupils поля invite_until и account_name. Персональный токен в журнал не передаётся.
- GET /join/:token возвращает teacher и personal без данных карточки. Для недоступной ссылки ответ 404.
- POST /register с role student и полем invite связывает аккаунт при создании. Вошедший ученик использует POST /join/:token. Успех возвращает 204. До истечения срока тот же аккаунт может повторить запрос. Недействительное или уже использованное другим учеником приглашение даёт 410. Если этот аккаунт уже связан с другой карточкой того же преподавателя, ответ 409. При ошибке регистрации транзакция откатывается.
- POST /teacher/invite выдаёт общую ссылку для новых учеников. Параметр ?rotate=1 заменяет её.

## Остальные методы

- POST /register, /login, /logout, /forgot, /verify-email, /redeem. GET и PUT /me. POST /visit принимает только landing_viewed и registration_started.
- GET /admin/product, /admin/stats, /admin/users. PUT /admin/users/:id. POST /admin/subscription принимает action activate, owner, revision, key, plan, months (1 или 12), note. Баланс ученика при этом не меняется.
- GET /works, /works/:id, /works/:id/history, /analytics. POST /works/:id/start, /works/:id/retry и /works/:id/submit.
- GET /teacher/tasks, /teacher/students, /teacher/sets. POST /teacher/tasks, /teacher/works, /teacher/media, /teacher/generate. PUT и DELETE /teacher/tasks/:id. PUT /teacher/works/:id/comment и /review с параметром attempt. PUT /teacher/:resource/:id/settings.
- GET /share/:token, POST /share/:token/claim. GET /media/:key требует прав на файл. GET /health проверяет связь с PostgreSQL.
