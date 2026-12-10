# Lazy Sheets

**Spreadsheets with room to think.** A first working version of Gaz's readable spreadsheet idea, using forest green, mint and clean white surfaces.

A cell expands vertically as you type. The whole row follows its tallest cell, so descriptions stay visible without moving data into a different record.

## What's built

- React spreadsheet editor with automatic multiline row sizing, editable column names, widths and roles; add rows/columns, remove columns, search and a 20-edit undo history.
- Basic arithmetic formulas, A1 references and `SUM(A1:B5)` ranges. A deliberately small parser; no JavaScript evaluation.
- Account registration/login, password hashing, secure production session cookies, CSRF protection, per-account SQLite storage and optimistic revision checks for cross-device conflicts.
- Excel `.xlsx`, CSV, JSON backup and browser Print / Save as PDF exports. CSV/JSON import. XLSX exports values, not executable formulas; JSON preserves formulas and column roles.
- Deterministic income, outgoing, cash-based surplus and margin calculations from selected column roles. GBP is the only financial reporting currency in V0.1. Invalid amounts are explicitly flagged.
- Optional Lazy Plus AI conversations through a server-side OpenAI adapter, contextual sheet totals, recent conversation, consent, usage caps and server-enforced entitlement. **No AI key or default model is included.**
- Account-accessible APK QR, generated locally from a configured direct HTTPS download URL. No credentials or account tokens are encoded.
- Native Android companion source: HTTPS workspace connection, sign-in using the same server, native speech dictation, review-before-send and answer read-aloud.
- An optional future upgrade website link. **No live checkout or payment processing.**

## Run on your computer

Requires **Node.js 22.13+** (Node 22 recommended), npm, and a writable persistent disk.

```sh
npm ci
cp .env.example .env
npm run dev
```

Open `http://localhost:5173`. The backend runs at port 3001 and Vite proxies `/api`. Sample data is fictional and shown only in the guest preview. New accounts start with an empty sheet unless you retain edits made to the sample.

```sh
npm test
npm run build
npm start
```

For serving the production build locally at port 3001, set `APP_ORIGIN=http://localhost:3001` with `NODE_ENV=development`. For a real deployment use `NODE_ENV=production` and an exact HTTPS `APP_ORIGIN`. Production deliberately refuses an HTTP origin.

Create an account, edit a sheet, and **Save sheet**. Saving is explicit, not automatic. Closing a tab with unsaved edits prompts a warning. Mobile and desktop share saved data; reopen a sheet to retrieve changes made elsewhere.

## AI and paid access

Set `AI_API_KEY` and `AI_MODEL` on the **server only** after choosing a model and spending budget. Never use `VITE_` variables for secrets. Leave the example values empty until then. API use is separate from a ChatGPT subscription.

Enable one account using the trusted operator command:

```sh
node --env-file-if-exists=.env server/set-plan.js person@example.com plus
```

The browser cannot grant itself Plus. Payments are not integrated; future billing must verify webhooks before changing entitlement. `UPGRADE_URL` can point to a future paid website.

AI receives server-loaded data from the signed-in account: deterministic totals for all rows, the last 40 nonempty rows (each cell capped at 300 characters), and up to six recent messages. It does not see other sheets or accounts, edit data or take actions. History is kept in memory only. Users must consent before each conversation request is accepted. Requests are limited to 30 per account per UTC day by default, eight per minute, 30 seconds, and 900 completion tokens. Failed provider attempts count towards the daily cap. This is an abuse/cost limit, not a guaranteed currency spend cap.

## Android and QR downloads

The Android source is in [`android/`](android). It requires an HTTPS deployment of this server. There is no hardcoded customer domain or API key. First launch asks for the workspace URL; desktop and phone then use the same account.

```sh
# JDK 17+, Android SDK platform 35/build-tools 35.0.0, Gradle 8.11.1
ANDROID_HOME=/path/to/android-sdk gradle -p android assembleDebug
```

The GitHub workflow also builds a **test APK** as an Actions artifact. Debug builds are for testing, not permanent customer updates: their signing identity may change between build machines. Before public downloads, create a release signing key, keep it outside Git, sign the release, test it on a real phone and publish the APK at a stable HTTPS URL. Set that URL in `APK_DOWNLOAD_URL`; the account QR and download button then activate automatically.

Talk opens Android's installed speech recognition service, which may send voice to its provider. The recognised text is placed in the assistant for review; it is not sent automatically. Read answer uses Android text-to-speech. Webview export downloads direct the user to their browser; the complete export workflow is on the web app. **An APK alone does not include hosting or turn AI on.**

## Status and practical limits

This is a tested development MVP, **not a commercial launch or a full Excel replacement**. Public source repository does not mean public customer data. No live service, paid subscription or customer APK release has been deployed.

- Up to 50 sheets per account, 1,000 rows, 26 columns, 5,000 characters per cell, and 2 MB per request. Intended for modest small-business sheets.
- Supported formulas: basic `+ - * /`, parentheses, single-letter cell references and rectangular SUM ranges. No Excel macros, pivot tables, merged cells, charts, multiple workbook tabs, advanced formula compatibility or XLSX import.
- Financial roles are explicit. Do not include a total row as well as its source transactions in an income/outgoing column, or both will count. Figures are cash-based summaries, not accrual accounts, tax calculations or financial advice.
- Excel's own row-height limit still applies to very long exported cells; the web editor has no fixed text clipping height. PDF uses browser printing and may become very small on extremely wide sheets.
- CSV exports protect formula-like text by prefixing an apostrophe. JSON is the lossless backup format, including for formulas. CSV imports require choosing financial column roles again.
- No password recovery, email verification, account deletion flow, collaboration/push sync, offline database, automatic backups or billing integration yet. These are launch gates, not hidden completed features.
- Production requires HTTPS reverse proxy, persistent disk, backups, privacy information and operational review. SQLite supports a single app instance; don't put its database on ephemeral/serverless storage.

Read the [learning brief](docs/LEARNING-BRIEF.md), [deployment guide](docs/DEPLOYMENT.md), [security and readiness notes](docs/SECURITY.md), and [verification record](docs/VERIFICATION.md).

## Project structure

```text
src/App.jsx         Spreadsheet, account, assistant and QR interfaces
src/core.js         Formula parser, CSV and integer-pence metrics
src/xlsx.js         Minimal safe OOXML workbook writer
src/style.css       Responsive forest / mint visual system
server/app.js       Authentication, storage, authorization and AI adapter
server/schema.js    Shared sheet validation
server/set-plan.js  Trusted operator entitlement command
android/            Native Android companion
tests/             See tests/ for core, API and component checks
.github/workflows/  Web checks and Android test APK build
```

No license has been chosen yet; a public repository is not itself an open-source license. Decide licensing before inviting external reuse or contributions.
