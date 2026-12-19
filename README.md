# Mizan

Hasan's day planner for Android, built on Assist. Download the latest `Mizan.apk` from Releases. First time: in Assist export a backup, then in Mizan → Settings → Import Assist backup.

# Assist

Hasan's personal all-in-one Android app. One APK, one shared cream/green theme, many mini-apps.

| App | What it does |
|---|---|
| **Reflect** (formerly Second Look) | Everything Second Look does: sections with emoji (create, edit, delete, drag to reorder, long-press a section to reorder), Did well / Mistakes / Summary tabs with swipe, repeats ("Did again" / "Happened again", N× counts, history of every time with edit/remove), similar-entry suggestions while typing, per-time reason and lesson, mark as fixed / not fixed (auto-reopens if it happens again), the 3-level Summary (most repeated first → every time with its lesson → that time's reason), the Fixed list with Reopen, and the backdating calendar. |
| **WFO Planner** | Tap a date → WFH / WFO / Leave, and add a train. WFO days are counted against 12 a month (leaves don't lower it). Trains: number, name, departure time, from → to, PNR, status (Not booked / Waitlist / RAC / Confirmed with coach and seat). Onward/return is worked out automatically; a "Still to book" list and a 7:45 am reminder on the day IRCTC booking opens (60 days before) cover trips with no ticket. |
| **Holdwise** | Gold, silver & SIP tracker. Scrapes live Trichy rates from Goodreturns directly on the phone (no Netlify), caches the last good rate, keeps its own daily rate history. Converter, SIP/lumpsum calculator, gold–silver ratio, trend chart. |
| **Blood Donation** | Log date (today/yesterday/date picker), hospital/blood bank, Voluntary checkbox. Countdown ring; reminders on day 89 and day 91 at 9 am. |

Home shows a glance card per app plus the animated app grid. Settings → Backup.

## Get the APK without Android Studio (GitHub builds it)

1. Push this folder to a **private** GitHub repo (branch `main`).
2. GitHub → **Actions** → "Build APK" runs by itself (about 5–8 minutes).
3. GitHub → **Releases** → latest → download **Assist.apk** on your phone and install it.

Every push builds a new release. All builds are signed with the same key (`android/app/assist.keystore`), so a new APK installs **over** the old one and keeps your data. Don't delete that file, and keep the repo private.

## Build the APK (on your laptop)

You need **Node 20+** and **Android Studio** (it brings the Android SDK and JDK).

```bash
npm install
npm test               # 52 unit tests
npm run apk            # builds the web app, syncs Android, runs Gradle
```

The APK lands at `android/app/build/outputs/apk/debug/app-debug.apk`. Copy it to your phone and install it (allow "install unknown apps" for your file manager the first time).

Prefer Android Studio? `npm run android:sync` then `npm run android:open`, and press ▶ with your phone plugged in.

If `npm run apk` says the SDK isn't found, create `android/local.properties` with
`sdk.dir=/path/to/Android/Sdk` (Android Studio → Settings → Android SDK shows the path).

## Try it in a browser

```bash
npm run dev
```

Everything works except live rates (browsers block cross-site requests to Goodreturns), notifications and the automatic Documents backup — those need the APK.

## Moving your Second Look data

Second Look and Assist are separate apps, so the data doesn't move by itself:

1. In **Second Look**: ⋯ → **Export backup**, save the file.
2. In **Assist**: ⚙ Settings → **Restore / import a backup file** → pick it.

It goes into Reflect only; Holdwise, Blood Donation and WFO Planner are not touched.

## Data & backup

- On the phone, all data lives in an on-device **SQLite** database (one row per app). In a browser it uses localStorage.
- **Automatic backup** every 7 days (checked whenever the app opens or resumes) to `Documents/Assist/assist-backup-YYYY-MM-DD.json`; the latest 4 are kept. If the phone refuses Documents access it falls back to the app's private storage.
- **Export backup now** shares the same JSON through the Android share sheet (save to Drive, WhatsApp to yourself, etc.).
- **Restore** replaces everything with a backup file and re-schedules blood donation reminders.

## Adding a new mini-app

1. Create `src/apps/<name>/` with a screen component (use `AppFrame` from `src/shell/ui.jsx` for the header + bottom bar + centre "+").
2. Add its default data to `DEFAULTS` and its key to `APP_KEYS` in `src/core/store.js` (this also puts it in the backup).
3. Add one entry to `src/registry.js`: name, animated icon, lazy screen import, and a `glance()` for the home card.
4. Put its pure logic in a `logic.js` and add tests under `tests/`.

## Notes

- **Holdwise rate parser** (`src/apps/holdwise/rates.js`) reads the first table's first data row on each Goodreturns Trichy page, same as the website did. It refuses readings that are out of range or move more than 10% versus yesterday or the last saved rate, and falls back to the last saved rate with its timestamp. If Goodreturns changes its layout, the parser fails loudly; update it and refresh `tests/fixtures/*.html` with a saved copy of the new page.
- Gold is valued at the 24K rate and 22K is derived as 24K × 22/24, as on the website.
- Notification IDs: Blood Donation uses 9101–9102; WFO booking reminders use the journey date as the ID (e.g. 20270130). Give each new app its own range.
- WFO trips: consecutive office days form one trip. It needs an onward train (on the first day or the night before) and a return train (on the last day or the day after). Weekends break a trip.
