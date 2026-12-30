# Asset Management System

Keeps every asset, repair and cost of a company in one place. One installation serves many companies, and no company can see another's data.

| Folder              | What is inside                                                      |
| ------------------- | ------------------------------------------------------------------- |
| `apps/api`          | NestJS API and Prisma schema. **All business rules live here.**     |
| `apps/web`          | Next.js web application. Shows pages and calls the API only.        |
| `apps/mobile`       | Expo (React Native) app for Android. Calls the same API.            |
| `packages/shared`   | Permission names, validation and types used by the API and the web. |
| `packages/messages` | All texts in English and Bangla, for the web and the mobile app.    |
| `tools/dev-db`      | Local PostgreSQL for development, no Docker needed.                 |
| `deploy`            | Docker Compose, Nginx and the [server guide](deploy/README.md).     |

## Start on a new computer

Needs Node.js 22.12 or newer and pnpm 10 (`npm install -g pnpm@10`).

```sh
pnpm install
pnpm run setup     # creates apps/api/.env with new secrets
pnpm db:start      # PostgreSQL on port 5433
pnpm build         # also creates the database client
pnpm db:migrate
pnpm db:seed       # demo companies, users and assets
pnpm dev           # web: http://localhost:3000   API: http://localhost:4000/api/docs
```

After a restart only `pnpm db:start` and `pnpm dev` are needed.

- To only look at the application, use `pnpm build` once and then `pnpm start`. It needs far less memory than `pnpm dev`.
- After a change in `packages/shared`, start `pnpm dev` again.

### Mobile app

Needs an Android phone with **Expo Go**, on the same Wi-Fi as the computer.

```sh
pnpm db:start
pnpm dev                          # or: pnpm start
pnpm --filter @ams/mobile dev     # scan the QR code with Expo Go
```

- The phone uses the API on the computer (port 4000). Windows may ask once to allow Node.js through the firewall.
- To use another server, start it with `EXPO_PUBLIC_API_URL=https://your-server`. A finished app without this setting uses the address in `apps/mobile/src/lib/config.ts`.
- **Without internet** the app still opens, shows what it loaded the last time (at most 7 days old), and keeps new tickets, service reports and audit scans on the phone (`features/offline`). They are sent when there is internet again and the app is open. Every ticket and photo has a key (`clientKey`), so sending one twice does not make two.
- **Notifications** are listed behind the bell on Home. Push messages (`features/alerts/push.ts`, sent by the API to `PUSH_API_URL`) need the installed app and a Firebase project. Expo Go on Android can not receive them.
- The tokens are kept in the phone's secure storage. The API gives them in headers to the mobile app only, never to a browser.

#### Build the APK

Expo builds it on its servers, so this computer needs no Android tools. It needs a free Expo account.

```sh
cd apps/mobile
npx eas-cli login
npx eas-cli init                              # once: writes the project id to app.json
npx eas-cli build -p android --profile preview    # gives a link to the APK
```

- The finished app uses the live server in `src/lib/config.ts`. That server must run a version of the API that knows the mobile app.
- For push messages: make a project on console.firebase.google.com, add an Android app with the package name from `app.json`, save its `google-services.json` in `apps/mobile`, add `"googleServicesFile": "./google-services.json"` under `android` in `app.json`, and upload the service account key with `npx eas-cli credentials`. Never commit that key.
- The package name can not change any more once the app is in the Play Store.

### Demo users

Company code `DEMO`. The password is `SEED_PASSWORD` in `apps/api/.env`.

| Email                 | Role                               |
| --------------------- | ---------------------------------- |
| `admin@example.com`   | Super Admin (sets up 2-step login) |
| `farhana@example.com` | Asset Manager                      |
| `shahin@example.com`  | Department Head                    |
| `rafiq@example.com`   | Technician                         |
| `store@example.com`   | Store                              |
| `mitu@example.com`    | General User                       |
| `sumon@example.com`   | Technician                         |
| `jahid@example.com`   | Technician                         |

The platform admin manages the client companies: company code `PLATFORM`, `platform@example.com`,
same password.

## How a ticket moves

```text
Open -> Assigned -> In progress -> Resolved -> Closed
                    ^  |           |
                    |  |           +-- not fixed yet: back to In progress
                    |  +-- Waiting for approval, for parts, or at a vendor
                    +---- approved, rejected, or work continued
```

- All rules about who may do what, and when, are in `apps/api/src/modules/tickets/ticket-rules.ts`.
  The API sends the possible actions with every ticket, so the web and the mobile app only draw buttons.
- The time limit stands still while a ticket waits for parts, a vendor or the user.
- A cost over the approval limit must be approved by somebody else before the work goes on.
- A resolved ticket without an answer closes by itself. The API checks this every hour.
- Limits and days are in Setup, Rules.

## Store, gate pass and vendors

- Parts of a service report leave the store when the report is saved, and come back when they are
  removed from it. While the cost waits for an approval nothing leaves. The store never goes below zero.
- Stock out by hand is only for parts without a ticket.
- An asset goes to a vendor from a ticket with work in progress. That makes the gate pass, stops the
  time limit, and puts the quote in the service report. The final cost replaces it when the asset is back.
- Who may approve costs also approves a quote over the limit by sending the asset. Others can not send it.
- An asset can have one open gate pass. Late ones and parts below their minimum show in the menu.

## Transfer, standby, clearance and scrap

- An asset changes its department or its user only with a transfer. The head of one of the two
  departments approves it, never the person who asked. The asset moves when the new user or
  department confirms that it arrived. The asset form can still give an unused asset its first user.
  A company without the transfer module changes all of this in the asset form.
- Taking assets back from an employee (Clearance) needs no approval. An employee who still has assets
  can not be switched off in Setup.
- A standby asset comes from the stock and belongs to a ticket. It is due when its day has passed or
  the ticket is closed.
- A scrap needs the approval of somebody else. The sale price can be added after that.
- An asset with an open ticket, an open gate pass or another request can not be moved or scrapped.
  These checks are in `apps/api/src/modules/asset-control/asset-moves.service.ts`.

## Maintenance, value and physical audit

- Every hour the API looks for servicing plans whose day has come and opens a ticket for each, in the
  name of the person who made the plan. While the last ticket of a plan is open, no second one is
  made. Turns that were missed are not made up.
- Planned servicing costs count as costs, but it is not a breakdown, so it does not count in the
  repair advice.
- Downtime: an urgent ticket means that the work has stopped, so it counts from the ticket until it
  is closed. Any other ticket counts from the start of the repair. The rule is in
  `apps/api/src/common/downtime.ts`.
- The value today goes down by the same amount each year, by the percent set for the category in
  Setup. Without a percent an asset keeps its price.
- Warranties and yearly contracts are shown some days before they end. The number of days is a rule
  in Setup.
- A physical audit writes down at its start what should be where. Each scan says found or wrong
  place. What was not scanned is missing when the audit ends.
- Scanning works with a USB scanner, by typing the code, or with the camera. Browsers give the camera
  only to https addresses and to `localhost`, so on a phone it needs the real server address.

## Requests, loans and software licenses

- **Request** (`RQ-…`): a department asks for assets. General users and technicians ask for themselves only, and nobody approves their own request. After the yes the store hands them out, all at once or in parts.
- **For good:** the asset moves at once and gets a finished transfer paper. **For some days:** it stays in its department and gets a loan (`LN-…`) with a day to come back.
- **Software license:** seats, end date and who uses it. The key is encrypted. Showing it is written in the audit log.

## Alerts, budget and monthly summary

- **Email and Telegram** work when `SMTP_URL` and `TELEGRAM_BOT_TOKEN` are set. Without them the app works as before and sends nothing. Each user connects Telegram and switches email off or on in "Alerts", under their name in the side panel.
- An alert is saved in the table `notifications` in the same transaction as the change, and `NotificationJob` sends it within half a minute. It tries five times. No Redis is needed for this.
- **When:** a new ticket (managers), a ticket is given (technician), a cost or a request needs a yes (who may approve), the answer (who asked), a repair is done (who reported it). At 8 in the morning one message with all that waits, such as low stock, late gate passes, and warranties and licenses that end.
- **Budget:** Setup, Budget has an amount for each department and year. Finished repairs count against it. The first month of the year is in Setup, Rules.
- **Monthly summary:** a PDF of last month goes to the addresses in Setup, Rules in the first days of a month. Reports has a button for any month.
- **Solved before:** a technician sees on a ticket how the same problem was solved on the same kind of asset, without the cost.

## Dashboard and reports

- The dashboard shows what the permissions of the user allow, so new roles need no work there.
- Reports are defined once in `packages/shared/src/schemas/reports.ts` (columns, sums, filters). The
  table on the screen and the Excel sheet are both made from that. To add a report, add it there, its
  names in `report-labels.ts`, and its rows in `apps/api/src/modules/reports/report-builders.ts`.
- Reports with repair costs also need the permission to see service reports.
- "Print or save as PDF" uses the print window of the browser.

## Files, stickers and backup

| Setting                 | File            | Meaning                                                                        |
| ----------------------- | --------------- | ------------------------------------------------------------------------------ |
| `STORAGE_DIR`           | `apps/api/.env` | Folder for uploaded photos and invoices.                                       |
| `SMTP_URL`, `MAIL_FROM` | `apps/api/.env` | Mail account for alerts and the monthly summary.                               |
| `TELEGRAM_BOT_TOKEN`    | `apps/api/.env` | Bot for Telegram alerts, from @BotFather.                                      |
| `BACKUP_DIR`            | `apps/api/.env` | Folder for the daily backup.                                                   |
| `BACKUP_S3_…`           | `apps/api/.env` | S3 bucket for a second copy. **Needed in production**, away from the server.   |
| `STORAGE_S3_…`          | `apps/api/.env` | S3 bucket for photos and invoices, instead of `STORAGE_DIR`.                   |
| `NEXT_PUBLIC_WEB_URL`   | `apps/web/.env` | Address inside the QR codes. Set it before `pnpm build` and printing stickers. |

`pnpm start` also runs the backup process: one backup a day, kept for 30 days. By hand:

```sh
pnpm db:backup
pnpm db:restore <backup file> <new database name>
```

A restore always makes a new database, so it can never destroy the running one. To use the restored
data, put the new name in `DATABASE_URL` and `DATABASE_ADMIN_URL`.

## Checks

```sh
pnpm typecheck && pnpm lint && pnpm test
```

API tests run against a separate `ams_test` database, which they rebuild each time. `pnpm db:start` must have been run.

## Rules for new code

**API**

- Every route needs `@Public()`, `@SignedIn()`, `@RequirePermission('assets.view')` or `@OnlyRole('SUPER_ADMIN')`. A route with none is refused.
- A new Setup list needs a schema in `packages/shared/src/schemas/master.ts`, an entry in the API's `master.registry.ts` and one in the web's `setup-config.ts`.
- Reach company data only through `DatabaseService.forCompany()`, and still filter by `companyId`.
- Validate input with a schema from `packages/shared` and `ZodPipe`.
- Throw `AppException` with a code. The web translates the code.
- Record each change with `AuditService` in the same transaction.

**Database**

- A new company table needs `company_id`, `@@unique([companyId, id])`, and `SELECT enable_tenant_rls('table_name');` in its migration. A test fails if that is forgotten.

**Web**

- Call the API only through `lib/api-client.ts`.
- Put text in `packages/messages/en.json` and `bn.json`. A missing key is a type error.
- Use the color names from `globals.css`. They change with the theme on their own.
- `components/ui` holds general parts, `features/<name>` the parts of one feature.

**Mobile**

- `src/app` holds only the screens (Expo Router). Parts of a feature go to `features/<name>`, general parts to `components/ui`, like on the web.
- Call the API only through `lib/api-client.ts`. Use the color names from `theme/colors.ts`.
- Add Expo packages in the version that belongs to the Expo SDK (`npx expo install <name>` shows it).

## Windows note

Windows Smart App Control blocks some unsigned developer tools. That is why this project uses pnpm 10 instead of 11+, pnpm workspace commands instead of Turborepo, and ESLint instead of oxlint.
