# Put the system on a server

One server runs everything with Docker Compose:

```text
internet -> Nginx (https) -> /api  -> API  -> PostgreSQL
                          -> /     -> web
backup: every day to the server's disk and to an S3 bucket elsewhere
certbot: renews the certificate
```

Only ports 80 and 443 are open. The database can not be reached from outside.

## What you need

- A server with Ubuntu, 2 CPUs, 4 GB memory and 40 GB disk or more, with
  [Docker Engine](https://docs.docker.com/engine/install/ubuntu/) and its Compose plugin.
- A domain, such as `assets.example.com`, whose A record is the address of the server.
- A private S3-compatible bucket at another provider for the backup.
- For alerts: a mail account and a Telegram bot from @BotFather. They can also come later.

## First start

Copy the project to the server and run these in its folder:

```sh
sh deploy/setup.sh assets.example.com   # creates deploy/.env with new secrets
nano deploy/.env                        # fill in BACKUP_S3_..., SMTP_URL, MAIL_FROM, TELEGRAM_BOT_TOKEN
```

**Keep a copy of `deploy/.env` in a safe place away from the server.** Without its `ENCRYPTION_KEY`
nobody with 2-step login can sign in after a restore.

```sh
cd deploy

# The first certificate. Port 80 must be free and the domain must already point here.
docker compose run --rm -p 80:80 --entrypoint certbot certbot \
  certonly --standalone --agree-tos -m you@example.com -d assets.example.com

docker compose build
docker compose up -d
docker compose ps                       # wait until api is "healthy"

# The first person. Prints a password that must be changed at the first sign-in.
docker compose exec api node dist/setup/first-admin.js you@example.com "Your Name"
```

Sign in at `https://assets.example.com` with company code `PLATFORM` and add the first client company.
There is no demo data on a real server.

## New version

```sh
cd deploy
docker compose exec backup node dist/backup/main.js now
docker compose build && docker compose up -d
```

The `migrate` service updates the tables before the new API starts. A new domain also needs a new
build, because the address is inside the QR codes.

## Backup

- Every day all data goes to the volume `backups` and to the S3 bucket, with new photos and
  invoices. Data files are kept for 30 days in both places. If the bucket can not be reached, the
  backup counts as failed. The Platform Admin sees that under Backups.
- On the first day of each month the newest backup is restored into a temporary database, which is
  deleted afterwards. A failure shows under Backups too.
- By hand: `docker compose exec backup node dist/backup/main.js now` (or `check` for the test restore).

### Restore

```sh
cd deploy
docker compose exec backup node dist/backup/main.js list
docker compose exec backup node dist/backup/main.js restore ams-2027-01-15T02-00-00Z.gz ams_restored
```

This always makes a new database. A file that is not on the server comes from the bucket. Then set
`DB_NAME=ams_restored` in `.env` and run `docker compose up -d`.

On a **new server**: put your copy of `.env` in `deploy`, do the first start without the last
command (no first person), and restore as above.

## Look for a problem

```sh
docker compose ps
docker compose logs --tail 100 api      # or web, nginx, backup, migrate, certbot
```

## Notes

- Redis is not part of it. Alerts wait in the table `notifications`, so they survive a restart, and
  the hourly work runs inside the API. For that reason run only one `api` container.
- Photos and invoices are on the disk of the server. `STORAGE_S3_...` keeps them in a bucket instead.
  Choose that before the first use: existing files are not moved by themselves.

## Free demo without a server

Only to show the system, never for real data: Vercel (web), Render (API) and Neon (PostgreSQL).

| Part   | Settings                                                                                      |
| ------ | --------------------------------------------------------------------------------------------- |
| Neon   | Use the address without `-pooler`. The role `asset_app` must exist before the migrations run. |
| Render | `render.yaml`. `DATABASE_URL` is the one of `asset_app`, never of the owner.                  |
| Vercel | Root directory `apps/web`. `API_URL` is the address on Render, needed when it builds.         |

The free API stops after some quiet minutes, so the first page is slow then and alerts wait.
Uploaded files are lost at each restart unless `STORAGE_S3_...` is set, and there is no daily backup.
