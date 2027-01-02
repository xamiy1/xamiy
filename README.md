# XAMİY

XAMİY is a bilingual Arabic/English company-management platform: one system for companies and stores — employees, attendance, payroll, taxes, invoices, inventory, POS and reports — under a single owner account with secure cloud sync.

- **Official website:** https://xamiy.com/
- **Repository:** https://github.com/xamiy1/xamiy
- **Hosting:** GitHub Pages

## Overview

The site root is a marketing landing page that hands off to the Business Pro workspace (`/business-pro/`). The workspace covers company structure and departments, employees with access keys and granular permissions, attendance/shifts/leave, payroll and taxes, professional invoices and point of sale, inventory and purchasing, tasks, reports and chained digital-signature approval flows — in an installable, offline-capable PWA shell with cloud sync under the owner's account.

Arabic uses right-to-left (RTL) layout; English uses left-to-right (LTR). Existing visual identity, navigation, and application behavior are maintained as project requirements.

## Repository layout

```text
.
├── index.html               # Marketing landing page (root): feature showcase, hands off to Business Pro
├── business-pro/index.html  # Business Pro workspace shell (the company-management app)
├── manifest.webmanifest     # PWA manifest (installable app)
├── sw.js                    # Service worker (offline shell + asset caching)
├── 404.html                 # Not-found page that redirects to the root
├── favicon.svg
├── icons/                   # PNG app icons (192, 512, maskable)
├── README.md
├── robots.txt
├── sitemap.xml
├── CNAME                    # Custom domain for GitHub Pages
├── .github/workflows/       # deploy.yml, qa.yml (fuzzer + visual), schema-gate.yml
├── assets/
│   ├── css/
│   │   ├── landing.css          # Landing page styles
│   │   ├── business-pro.css     # Business Pro theme
│   │   ├── ux-v99.css           # Shared UX layer (touch targets, menus, toasts)
│   │   └── site-pages.css       # Static site pages (about, faq, support, ...)
│   └── js/
│       ├── landing.js           # Landing: SW registration + AR/EN toggle
│       ├── business-pro.js      # Workspace UI: auth screens, wizard, tools, forms
│       ├── business-pro-core.js # Catalog/state/sync core shared by BP modules
│       ├── business-pro-*.js    # Editor, stats, office 2D, presentations, contact, templates, scene
│       ├── tips.js / tips-data.js
│       ├── idb-store.js         # IndexedDB-backed local storage layer
│       └── supabase-config.js   # Public Supabase project config (anon key only)
└── supabase/                # schema.sql mirror + migration/rollback files (see SUPABASE_SETUP.md)
```

The root landing is a static page (no app code); all application logic lives in the Business Pro workspace under `/business-pro/`, which loads its modules in the order listed in its shell.

## Development

This is a static web application and currently has no build step. Open `index.html` for a basic preview. For browser storage, service workers, and secure-context APIs, serve the repository with a local HTTP server or use GitHub Pages.

Asset paths are relative to the site root. The custom domain serves the application from `/`.

To run the automated tests (requires Node.js):

```bash
npm install
npm test
```

You can also run them individually (`npm run test:smoke`).

To run the workflow scenario fuzzer — seeded simulated Business Pro journeys (company registration through the real wizard, then randomized navigation, tool forms and owner re-logins) driven by fake data pools to discover crashes, state corruption and silent validation failures:

```bash
node tests/workflow-scenarios.js --advanced 50        # 50 seeded journeys
node tests/workflow-scenarios.js --advanced 1 --only advanced:42   # replay one scenario
```

Each scenario derives its seed from `--seed`, the group, and its index, so failures replay deterministically. The run writes a markdown report to `tests/reports/` listing every discovered issue with a repro command.

## Progressive web app

The app is installable: `manifest.webmanifest` plus the icons in `icons/` make XAMİY installable from the browser, and `sw.js` provides an offline shell with stale-while-revalidate caching for first-party assets. Bump the cache `VERSION` inside `sw.js` when shipping asset changes that must invalidate cached copies immediately.

## Third-party components


## Data and privacy

The current implementation uses browser local storage for application data. Export a backup before clearing browser data or changing devices. Do not commit real user records, passwords, access tokens, or API secrets.

Test backup restoration with disposable sample data before relying on it for important records.

## Search engine optimization

The public root page includes a descriptive title and meta description, canonical URL, Open Graph and Twitter metadata, and WebApplication structured data. `robots.txt` references `sitemap.xml`. The sitemap currently lists the public root URL only; add other genuinely public, indexable pages if they are introduced later.

Do not expose private account data or authenticated content to search crawlers. Keep the canonical URL aligned with the production domain.

## Release and maintenance rules

- Preserve the XAMİY visual identity, navigation, and existing features.
- Review the latest `main` branch before each change.
- Test affected functionality, Arabic/English switching, RTL/LTR, and responsive layouts.
- Do not change DNS, GitHub Pages, HTTPS, or production deployment configuration without explicit approval.
- Do not publish untested changes. Record the actual tests and known limitations.

## License

No open-source license is currently declared. All rights remain with the project owner unless a license is added.

## XAMİY Business Pro (`/business-pro/`)

Company workspace with registration, owner and per-employee access keys, per-tool permissions, a generated template catalog, linked tools (link, fetch, calculate, total), staged signature flows, and a customisable dashboard. The owner builds the structure and views the work; employees enter and sign records. Only fully signed records count in totals.

The system editor is a visual canvas: each tool is a card that can be dragged, customised in a side panel, and connected to another card. The "+" menu adds sections such as sales, stock or a queue screen. A gallery offers 53 business types with three ready templates each.

All data stays in the browser (`localStorage`), so employees sign in on the same device and permissions and signatures are enforced by the interface only. Multi-device access needs a backend.

### Statistics, XCompany 2D and XContact (owner)

- `business-pro-stats.js`: revenue, spending, profit and activity charts from fully signed records. Each tool's money role is guessed from its name and can be changed under "Money sources". The sample preview is labelled and never saved.
- `business-pro-office.js`: the company as an SVG camera view, with building styles, one desk per active employee, a camera close-up, and shift time left.
- `business-pro-contact.js`: owner messages; important ones fill the employee's screen and ask to confirm or ignore. Delivery is between tabs of one browser, or at the next sign-in on it.

### Tips under "add" forms

`assets/js/tips-data.js` holds the original bilingual sentences and company facts; `assets/js/tips.js` adds computed examples and shows one at a time (0.5 s per word) under add forms. Write new entries in your own words; do not paste quotes or text from other sites.
