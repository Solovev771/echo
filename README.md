# Аура · Special меню

Цифровое меню заведения **Аура** и рабочий каталог авторских кальянных миксов.

## Что внутри

- Веб-меню с вкладками **Меню**, **Special** и **ChefsMix** (палитра: жёлтый / чёрный / оранжевый)
- 9 авторских миксов со сторитейлингом, зонами зала и процентами для станции
- Рабочие документы:
  - [`docs/AURA_Kontseptsiya.docx`](docs/AURA_Kontseptsiya.docx) (+ PDF)
  - [`docs/AURA_Special_miksy.docx`](docs/AURA_Special_miksy.docx) (+ PDF)
- Генераторы: `scripts/build-concept-doc.py`, `scripts/build-mixes-doc.py`

## Склад (`/stash`)

Склад табака в стиле Ауры (как The Stash, без смен/отчётов/таймеров):

- 2 точки: Широкая (Москва, м. Медведково, 29) и Стрекалова (Королёв, ул. Космонавта Стрекалова, 54)
- ChefsMix на точке: Phoenix, Abyss, Gaia, Aether с техн./гостю/%
- бренды → ароматы → остатки (г); быстрые −20/+50 и точные операции: приход, расход, инвентаризация с комментарием (тап по остатку или меню ⋯)
- журнал движений `/stash/<точка>/history`: кто, когда, сколько (по дням, московское время, фильтры)
- переименование/удаление ароматов; админ добавляет, переименовывает и удаляет бренды
- «Сотрудники» `/stash/team` (только админ): на каждой точке 3 места помимо админа, люди регистрируются сами на `/stash/register`, журнал показывает кто и когда менял остатки
- вход по email/паролю; 2 основных админа из env (их нельзя удалить)
- ставится на телефон как приложение (PWA «Аура · Склад», манифест `/stash/manifest.webmanifest`)

Таблицы создаются сами при первом запросе (`src/stash/ensure.ts`), миграции не нужны.

Локально: скопируйте `.env.example` → `.env`, задайте секреты и админов, затем откройте [http://127.0.0.1:3847/stash](http://127.0.0.1:3847/stash).

### Как сейчас устроен сайт

Один проект Next.js крутится на **Vercel** (серверы в Европе: Стокгольм / Франкфурт).

| Адрес | Что это |
| --- | --- |
| `https://www.hpaura.su` | Основной домен → тот же Vercel |
| `https://echo-inky-chi.vercel.app` | Прямой адрес Vercel (тот же сайт) |

Склад (`/stash`) — та же программа. Остатки лежат в облачной БД **Turso**, не на телефоне.

Если из России не открывается `hpaura.su`, сначала проверьте `echo-inky-chi.vercel.app`:

- **vercel.app открывается, домен нет** → проблема DNS у провайдера. Смените DNS на `8.8.8.8` или подождите.
- **оба не открываются** → до Vercel из сети не достучаться. Нужен другой вход (Cloudflare перед доменом или второй хост). Дублёр на том же Vercel не поможет.

### Выкат на Vercel + домен `hpaura.su`

1. Создай бесплатную БД [Turso](https://turso.tech) → скопируй `TURSO_DATABASE_URL` и `TURSO_AUTH_TOKEN`
2. В Vercel: **Add New Project** → подключи этот репозиторий (через GitHub-зеркало Origin или CLI `npx vercel`)
3. Environment Variables в Vercel:
   - `TURSO_DATABASE_URL`
   - `TURSO_AUTH_TOKEN`
   - `STASH_SESSION_SECRET` (длинная случайная строка)
   - `STASH_ADMIN_EMAIL` / `STASH_ADMIN_PASSWORD`
   - `STASH_ADMIN2_EMAIL` / `STASH_ADMIN2_PASSWORD`
   - `CRON_SECRET` (длинная случайная строка — ежедневный бэкап и автомиксы)
4. Deploy
5. Domains → добавь `hpaura.su` и `www.hpaura.su`
6. У регистратора домена укажи DNS-записи, которые покажет Vercel (обычно A/CNAME)
Склад откроется как `https://hpaura.su/stash`.

### Резервные копии склада

- Каждую ночь в **06:00 МСК** Vercel вызывает `/api/stash/backup` и пишет сжатый снимок в таблицу `stash_backups` (храним 21 день).
- Админ: страница **Сотрудники** → блок «Резервные копии» → «Сделать сейчас» / «Скачать».
- Для выгрузки по API (скрипты) задайте `CRON_SECRET` в Vercel.

### Помощники сайта (SEO / UX / мониторинг)

На стек **Next.js + Vercel** из короткого списка поставлены только подходящие:

| Что | Зачем | Статус |
| --- | --- | --- |
| **Vercel Analytics + Speed Insights** | трафик и Core Web Vitals | код уже в `layout`; в кабинете Vercel включите Analytics и Speed Insights |
| **Microsoft Clarity** | тепловые карты и записи сессий на публичном меню | код готов; задайте `CLARITY_PROJECT_ID` в Vercel (не крутится на `/stash`) |
| **NIUEXA Auto-Fix** | скрипт правок meta/schema/a11y | код готов; после скана на aeo.niuexa.ai задайте `NIUEXA_AUTOFIX_TOKEN` |
| **Постоянный SEO** | JSON-LD, Open Graph, `robots.txt`, `sitemap.xml` | уже в репозитории (лучше для ботов, чем только JS-оверлей) |

Не ставили (не подходят без другого хостинга/подписки): Balanseo / Cloudflare Workers (сайт не за Cloudflare), Search Atlas Autopilot (отдельный SaaS, не скрипт), Hotjar (дублирует Clarity).

В Vercel → Environment Variables добавьте при необходимости:

- `CLARITY_PROJECT_ID` — Project ID из [clarity.microsoft.com](https://clarity.microsoft.com)
- `NIUEXA_AUTOFIX_TOKEN` — токен скрипта после скана страницы

## Запуск

```bash
npm install
npm run dev
```

Откройте [http://127.0.0.1:3847](http://127.0.0.1:3847).

Документы в браузере (если PDF/Word не открываются из чата):

- [Карточка микса — варианты](http://127.0.0.1:3847/card) — разворот + оборот, QR пустой
- [Все файлы с превью](http://127.0.0.1:3847/files)
- Меню: [http://127.0.0.1:3847](http://127.0.0.1:3847)

Карточка: `npm run doc:card` → варианты `mist` / `horizon` / `orb` (PDF 2 стр.: внутри и оборот).
Статика в `public/files/`. Шрифты: `assets/fonts/`.

## Документ миксов

Пересобрать DOCX:

```bash
pip install python-docx
python3 scripts/build-mixes-doc.py
```

В документе: карта меню, рекомендуемые итерации (метка «МЕНЮ»), все тестовые итерации, граммовка на 20 г, сторитейлинг для гостя и правила станции.

