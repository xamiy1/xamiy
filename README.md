# XAMİY

XAMİY is a bilingual Arabic/English platform for personal and business finance management.

- **Official website:** https://xamiy.com/
- **Repository:** https://github.com/xamiy1/xamiy
- **Hosting:** GitHub Pages

## Overview

The application combines personal, shop, and business finance tools in a responsive interface. Features include transaction tracking, budgets, goals, reports, calculators, account preferences, recurring transactions, inventory with barcode intake, a point-of-sale flow, staff/attendance/payroll tools, data backup/restore, and an installable offline-capable PWA shell.

Arabic uses right-to-left (RTL) layout; English uses left-to-right (LTR). Existing visual identity, navigation, and application behavior are maintained as project requirements.

## Repository layout

```text
.
├── index.html              # Single-page application shell + SEO/PWA metadata
├── manifest.webmanifest    # PWA manifest (installable app)
├── sw.js                   # Service worker (offline shell + asset caching)
├── 404.html                # Not-found page that redirects to the root
├── favicon.svg
├── icons/                  # PNG app icons (192, 512, maskable)
├── README.md
├── robots.txt
├── sitemap.xml
├── CNAME                   # Custom domain for GitHub Pages
├── .github/workflows/deploy.yml
└── assets/
    ├── css/
    │   ├── app.css            # Core theme, landing page, sections, settings, POS
    │   └── dashboard-v2.css   # Dashboard and chart presentation
    ├── js/
    │   ├── app.js                  # Core app: state, auth, sections, settings, game, recurring, backup
    │   ├── inventory-foundation.js # Enhanced inventory: products, movements, archive
    │   ├── pos.js                  # Point of sale: cart, checkout, receipts
    │   ├── inventory-pos-workflow.js # Barcode intake (camera/USB) + quick-sale modal
    │   └── dashboard-v2.js         # Dashboard charts, chart settings, account backup embed
    └── vendor/
        ├── zxing.min.js            # ZXing barcode decoder (lazy-loaded camera fallback)
        └── zxing-LICENSE.txt       # Apache-2.0 license for the vendored ZXing library
```

Script order matters: `app.js` defines the shared globals (`S`, `P`, `t`, `Dt`, …) and the later files extend it.

## Development

This is a static web application and currently has no build step. Open `index.html` for a basic preview. For browser storage, service workers, and secure-context APIs, serve the repository with a local HTTP server or use GitHub Pages.

Asset paths are relative to the site root. The custom domain serves the application from `/`.

To run the automated tests (requires Node.js):

```bash
npm install
npm test
```

You can also run them individually (`npm run test:smoke`, `npm run test:toast`).

To run the workflow scenario fuzzer — 1000 seeded simulated user journeys per account type (personal, business, advanced) driven by fake data pools (names, amounts, dates, barcodes) to discover crashes, state corruption and silent validation failures:

```bash
node tests/workflow-scenarios.js                      # 1000 × 3 groups
node tests/workflow-scenarios.js --personal 50        # smaller pilot
node tests/workflow-scenarios.js --only business:42   # replay one scenario
```

Each scenario derives its seed from `--seed`, the group, and its index, so failures replay deterministically. The run writes a markdown report to `tests/reports/` listing every discovered issue with a repro command.

To verify the toast layer (success/failure variants stacked above every modal, enter/exit animation, auto-hide):

```bash
node tests/toast-test.js
```

## Progressive web app

The app is installable: `manifest.webmanifest` plus the icons in `icons/` enable the in-app **Install XAMİY** action, and `sw.js` provides an offline shell with stale-while-revalidate caching for first-party assets. Bump the cache `VERSION` inside `sw.js` when shipping asset changes that must invalidate cached copies immediately.

## Camera barcode scanning

The inventory barcode camera uses the browser-native `BarcodeDetector` when available (Chrome/Edge) and lazily loads the vendored ZXing decoder (`assets/vendor/zxing.min.js`) on other browsers (Safari, Firefox) or when the native API fails. The vendor file is loaded only on first camera use, so it does not affect initial page load.

## Third-party components

- **ZXing** (`assets/vendor/zxing.min.js`) — barcode decoding library, © the ZXing authors, licensed under the Apache License 2.0. See `assets/vendor/zxing-LICENSE.txt`.

## Data and privacy

The current implementation uses browser local storage for application data. Export a backup before clearing browser data or changing devices. Do not commit real user records, passwords, access tokens, or API secrets.

Test backup restoration with disposable sample data before relying on it for important records.

## Recurring transactions

Recurring schedules support daily, weekly, monthly, and yearly frequencies. Generation is handled by the client when the app is opened or active; it is not a server-side scheduler.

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
