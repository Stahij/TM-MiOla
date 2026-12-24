# ТМ MiOla

Эталонный интернет-магазин авторских изделий ручной работы.

## Локальный запуск

```bash
npm install
npm run dev
```

## Production build

```bash
npm run build
npm start
```

## Первый этап

- Адаптивная главная страница магазина.
- Три темы оформления: Romantic Cottagecore, Frosted Glassmorphism и Soft Kawaii.
- Выбор темы сохраняется в браузере.
- Каталог намеренно пустой: демонстрационные товары не добавляются.

## План интеграции

Следующие модули: серверная база данных и авторизация, административная панель и CRUD каталога, медиатека, корзина и оформление заказа, клиентский кабинет, оплата и доставка, AI Product Studio.

Шрифты на первом этапе системные; внешние Google Fonts API не используются.


## Backend setup

The store uses PostgreSQL through Prisma. Configure these server-side environment variables before starting the application:

- \`DATABASE_URL\` — PostgreSQL connection string.
- \`SESSION_SECRET\` — random secret with at least 32 characters.
- \`ADMIN_EMAIL\` and \`ADMIN_PASSWORD\` — first administrator account; the password must contain at least 12 characters.

For a new database, run \`npm run db:migrate\` and then \`npm run db:seed\`. Do not use a temporary database for real customer orders: the database must have persistent storage and a backup policy.

Customer accounts, guest/customer carts, and order records are stored in PostgreSQL. Payment method selection currently records the buyer's preference; it does not charge a card or initiate a provider payment. Delivery cost is marked pending until the store confirms the carrier and destination.
