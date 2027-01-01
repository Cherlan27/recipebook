# Recipebook

A recipe management app with a FastAPI backend and a Vue 3 frontend.

## Prerequisites

- [uv](https://docs.astral.sh/uv/) (Python dependency management)
- [Node.js](https://nodejs.org/) 18+ with npm
- `make` — on Windows, install via Git Bash/MinGW (not available natively; see [docs/arc42/adoc/11_technical_risks.adoc](docs/arc42/adoc/11_technical_risks.adoc))

## Local Setup

```
git clone <repo-url>
cd recipebook
```

## Running Backend and Frontend

Start both together:

```
make dev
```

Or start them individually:

```
make backend   # equivalent to: cd backend && RECIPEBOOK_API_DOCS=1 uv run uvicorn app.main:app --reload
make frontend  # equivalent to: cd frontend && npm run dev
```

The backend runs at `http://localhost:8000` (health check at `/health`), the frontend dev server at `http://localhost:5173`.
`make backend` switches the API documentation on (`/docs`); it is off in every
other run.

### Database migrations

The database schema is versioned with [Alembic](https://alembic.sqlalchemy.org/)
(see [ADR-8](docs/adr/0008-alembic-migrations-at-startup.md)). Pending migrations
run automatically every time the backend starts, so `make backend` always
brings `backend/data/app.db` up to date; there is no separate command.

After changing a model in `backend/app/models/`, create a revision, review the
generated file in `backend/app/db/migrations/versions/` (constraints, defaults,
`ON DELETE` rules), and commit it together with the model change:

```
cd backend && uv run alembic revision --autogenerate -m "describe the change"
```

If a model change has no revision, the test that compares the migrated schema
with the models fails in `make check`.

## Running Tests

```
cd backend && uv run pytest
cd frontend && npm test
```

## Self-Hosted Deployment

Runs the application as two Docker containers on one device (a Raspberry Pi):
the backend serves the built frontend and the API from one origin, so no CORS
configuration is needed (see [ADR-7](docs/adr/0007-single-container-deployment.md)),
and a Caddy proxy in front of it serves the application under a public name
with HTTPS (see [ADR-16](docs/adr/0016-public-https-access-with-caddy.md)).
Every device — at home and outside — opens the same HTTPS name; the
application port 8090 answers only on the device itself. Tested with a
Raspberry Pi (`linux/arm64`) as the target device; the same Dockerfile also
builds on `linux/amd64` for local verification.

### Prerequisites on the target device

- [Docker Engine](https://docs.docker.com/engine/install/) with the Compose
  plugin (`docker compose version`). `make` is **not** required — deployment
  does not go through the root Makefile.
- A directory for the database file, on **local storage**. SQLite's file
  locking is unreliable on NFS/SMB shares, so do not point the data directory
  at a NAS share mounted into the host filesystem.
- A free [DuckDNS](https://www.duckdns.org/) name and a router you can
  configure; the examples below use a FritzBox.

### Steps

1. Clone the repository on the target device:

   ```
   git clone <repo-url>
   cd recipebook
   ```

2. Create the data directory and make it writable by the container's user
   (UID/GID `1000:1000` by default — the default account on Raspberry Pi OS):

   ```
   mkdir -p data
   sudo chown -R 1000:1000 data
   ```

   If the device's primary account uses a different UID/GID, set
   `RECIPEBOOK_UID` and `RECIPEBOOK_GID` in `.env` (step 3) instead of
   `1000:1000`; `id -u` and `id -g` print them. A value set with `export`
   would be lost in the next shell.
   If the container cannot write to `data/`, it fails at startup with an
   error naming the configured database path — that error is the symptom of
   this mismatch.

3. Copy `.env.example` to `.env` and set `RECIPEBOOK_DOMAIN` to the public
   name (see "The public name" below). The deployment stops with an error
   naming the missing value when it is not set:

   ```
   cp .env.example .env
   ```

4. Build and start the containers:

   ```
   docker compose up -d --build
   ```

   The application image is built directly on the target device from source;
   nothing is pushed to a registry. The Caddy image (`caddy:2-alpine`) is
   pulled from Docker Hub. Caddy starts when the application is healthy.

### The public name

The application is reachable under a free [DuckDNS](https://www.duckdns.org/)
name like `yourname.duckdns.org`. The name points to the IPv4 address of the
home connection; the router keeps it up to date. The name appears in public
certificate lists (for example crt.sh), so it should hold nothing personal.

Create the name on the DuckDNS website; the site shows the token the router
needs (next section).

### Opening the application to the internet

Caddy rejects request bodies larger than 1 MB, with one exception: the recipe
photo address allows up to 16 MB (ADR-17), and the application checks the
session before it reads a photo body. Caddy ends a request whose body is not
complete after 30 seconds, and the application container may use at most
512 MB of memory.

Do the steps in this order.

1. Deploy the application (the steps above, 1 to 4). From the deploy until
   the ports are open (step 6), the application is reachable only through the
   SSH tunnel.
2. Configure the router to update the DuckDNS name. In the FritzBox:
   *Internet* > *Permit Access* > *DynDNS* (German: *Internet* > *Freigaben*
   > *DynDNS*), provider *User-defined*, update URL:

   ```
   https://www.duckdns.org/update?domains=<yourname>&token=<pass>&ip=<ipaddr>
   ```

   Replace only `<yourname>` with your DuckDNS name; the FritzBox fills in
   `<pass>` from its password field, which holds the token, and `<ipaddr>`
   itself. User name: any value. Domain name: `<yourname>.duckdns.org`. The
   token goes into the password field of the router and nowhere else — never
   into the repository and never onto the device. At DuckDNS the IPv6 field
   stays empty: the deployment serves IPv4 only (ADR-16 D3).
3. Wait until the name answers with the current IPv4 address of the home
   connection (the DuckDNS website or `nslookup <yourname>.duckdns.org`).
4. Check the deployment through the SSH tunnel, before any port is open:

   ```
   ssh -L 8090:localhost:8090 <user>@<device>
   ```

   Then open `http://localhost:8090/health` in the browser on the computer
   where you started the tunnel; it answers `{"status":"ok"}`.
5. Create the first account; every page needs a login, so nobody can use the
   app before it exists (also after an upgrade of an existing deployment):

   ```
   docker compose exec recipebook python -m app.cli add-user <username>
   ```

   The command asks for a password twice without showing it; the password must
   have 12 to 128 characters.
6. Open TCP ports 80 and 443 in the router and forward them to the device.
   Caddy asks for the TLS certificate when it starts; with the ports closed
   these attempts fail and it retries with growing pauses. After opening the
   ports, restart it and watch the log:

   ```
   docker compose restart caddy
   docker compose logs -f caddy
   ```

   The log shows the certificate arriving; this can take a minute.
7. Check from a mobile network (not from the home Wi-Fi): open
   `https://<yourname>.duckdns.org` — the browser accepts the certificate and
   the login works. And `http://<yourname>.duckdns.org:8090` must not answer.
   From the home network, `http://<device-ip>:8090` must not answer either.

### Emergency access with an SSH tunnel

Port 8090 is bound to the loopback address of the device only
(`127.0.0.1:8090:8000`), so the home network cannot reach the application
directly. If the name, the router or the certificate fails, the application
stays reachable over SSH:

```
ssh -L 8090:localhost:8090 <user>@<device>
```

Then open `http://localhost:8090` in the browser on the computer where you
started the tunnel. The tunnel needs no open router ports and works without
TLS. The login over the tunnel needs a browser that accepts `Secure` cookies
on `http://localhost` — Chrome, Edge and Firefox do, Safari does not.

### Managing accounts

There is no registration and no password reset by email; the operator manages
accounts with the command inside the container:

```
docker compose exec recipebook python -m app.cli add-user <username>      # new account
docker compose exec recipebook python -m app.cli set-password <username>  # new password
docker compose exec recipebook python -m app.cli block <username>         # block the account
docker compose exec recipebook python -m app.cli unblock <username>       # unblock it
```

A new password and blocking end all sessions of the account, so the person is
out at once. Usernames are matched without regard to case and surrounding
spaces.

### Importing a recipe collection

The command `import-recipes` creates many recipes from a prepared JSON file,
as a one-time import on the server. The file holds a list of recipe objects;
each object has the fields of the recipe form — `name` (required), `effort`
(1 to 3), `time_minutes`, `servings`, `kids_favorite` (0 to 10),
`ingredients`, `steps`, `tags` (a list), `source_url` and `meal_prep` (true or
false) — and may name a photo in `photo_file`. The photo lies in the folder
`photos` next to the JSON file and is named by its plain file name. An invalid
entry or a field the app does not know stops the import and is named with its
reason. An example:

```json
[
  {
    "name": "Tomato soup",
    "effort": 1,
    "time_minutes": 30,
    "servings": 4,
    "tags": ["Soup", "Vegetarian"],
    "source_url": "example.com/soup",
    "meal_prep": true,
    "photo_file": "tomato-soup.jpg"
  }
]
```

1. Copy the file and the `photos` folder to `data/import/` on the device, so
   that they are `/app/data/import/<file>` and `/app/data/import/photos/`
   inside the container.
2. Back the database up first (see [Backing up the database](#backing-up-the-database)).
3. Run the dry run. It reports the recipes it would create, the entries it
   skips and every photo problem, and writes nothing:

   ```
   docker compose exec recipebook python -m app.cli import-recipes /app/data/import/collection.json
   ```

4. Run the import with `--write`; it gives the same report about what it did.
   Recipes whose name already exists are skipped, so a second run creates
   nothing twice, and the import creates everything or nothing. Run it when
   nobody uploads photos: the import shares the memory of the app container.

   ```
   docker compose exec recipebook python -m app.cli import-recipes /app/data/import/collection.json --write
   ```

5. Delete `data/import/` on the device when the import is done.

### Failed logins and the container log

Every successful login, every failed login and every start of a login wait is
written to the container log, without passwords or session tokens. Failed
logins of one username slow further logins down (5 failures, then 30 seconds
wait); failed logins of one client address stop further logins from it after
20 in 15 minutes, and the address comes from the proxy, so a forged header
does not help. Find the entries with:

```
docker compose logs recipebook | grep -i login
```

### Environment variables

The deployment reads its values from `.env` on the device (see
`.env.example`); the rest it sets in `docker-compose.yml`.

- `RECIPEBOOK_DOMAIN`: the public name of the application (a DuckDNS name).
  Required — the deployment stops with an error naming it when it is missing.
- `RECIPEBOOK_SESSION_COOKIE_SECURE` (default `false`, the deployment sets
  `true`): adds `Secure` to the session cookie; only over HTTPS.
- `RECIPEBOOK_CORS_ALLOWED_ORIGINS` (default `['http://localhost:5173']`, the
  deployment sets `[]`): the origins allowed to call the API from another
  page; the deployment serves one origin and allows none.
- `FORWARDED_ALLOW_IPS` (set by the deployment to the address of the Caddy
  container): the addresses Uvicorn trusts for `X-Forwarded-For`; the client
  address of the login limit comes from there.
- `RECIPEBOOK_API_DOCS` (default `false`): serves `/docs`, `/redoc` and
  `/openapi.json`. `make backend` switches them on for development.
- `RECIPEBOOK_UPLOAD_PATH` (default `backend/data/photos`, container:
  `/app/data/photos`): the folder the recipe photo files live in (ADR-17).
  It is created and checked for writing at startup; when it is not usable,
  the container does not start and the error names the path. The default in
  the container lies inside the bind-mounted `data/` directory, so photos
  survive restarts and rebuilds like the database. Every recipe has one
  photo, at most 15 MB; the proxy allows 16 MB on the photo address (ADR-17).

### Database migrations on container start

Every container start applies pending database migrations to
`data/app.db` before the application serves requests; nothing has to be run
by hand. A failing migration keeps the container from starting: the process
exits with a non-zero status and the error ("Database migration failed for
...") is in `docker compose logs`.

Before applying pending migrations to an existing database, the application
copies the file to `data/app.db.bak-<revision>`, where `<revision>` is the
schema version the database had before the migration (`base` if it had none,
e.g. `app.db.bak-base` on the first start after this feature was introduced).
Copies are only written when migrations are pending, an existing copy is never
overwritten (the log then says `Database backup skipped` and names the file),
and they are never cleaned up automatically — delete old ones by hand when you
no longer need them. The migration progress and each copy written or skipped
are logged (`docker compose logs`). The `app.db.bak-base` left by the first
start after this feature was introduced is a copy of the empty database from
before it; it can be deleted once you have checked that start in the logs.

On every start, also when nothing was migrated, the application checks the
database for rows that point at rows that no longer exist (`PRAGMA
foreign_key_check`). If it finds any, it does not start and the log says
`Database has foreign key violations: ...` followed by the offending rows. A
migration can cause this, and so can a delete made directly in the database
with the `sqlite3` tool, which does not enforce foreign keys by default. Either
repair the listed rows or restore a copy as described below; the container keeps
failing its start until one of the two is done.

To restore a copy after a failed or unwanted migration:

1. Stop the container (`docker compose down`).
2. Pick the copy named after the revision of the release you go back to. If the
   failed deployment wrote more than one copy, that is the oldest of them (a
   later start may have copied a half-migrated file). The revision of a release
   is the newest file in its `backend/app/db/migrations/versions/`. For a copy,
   this one-liner (the `sqlite3` command-line tool is not installed on the Pi or
   in the image) prints its revision:

   ```
   python3 -c "import sqlite3, sys; print(sqlite3.connect('file:' + sys.argv[1] + '?mode=ro', uri=True).execute('SELECT version_num FROM alembic_version').fetchone())" data/app.db.bak-<revision>
   ```

   A `bak-base` copy was never migrated and has no `alembic_version` table, so
   the command fails with `no such table: alembic_version`; that is the answer
   (`base`).
3. Replace `data/app.db` with that copy, then **rename the copy** with a unique
   suffix, for example `app.db.bak-<revision>.restored-<YYYYMMDD>`. Otherwise
   its name stays taken, the next deployment skips its backup, and the data
   entered in between is not copied before the migration runs again. The date
   keeps a repeated restore from replacing an earlier renamed copy.
4. Check out the previous release and start it again with
   `docker compose up -d --build`.

### What persists, and what doesn't

The `data/` directory is bind-mounted into the container, so the database
survives `docker restart` and `docker compose up -d --build` (rebuilding the
image and recreating the container). It does **not** survive
`docker compose down -v`, deleting the `data/` directory, or storage failure
(e.g. an SD card dying on the Raspberry Pi). Surviving restarts is not a
backup: the only copies the application makes are the migration copies
described above, and they live on the same storage as the database. Back up
`data/` yourself to protect against storage failure (next section). A backup
needs the database **and** the `data/photos/` folder: restoring only the
database makes the photos of the recipes answer "not found", and the pages
show their placeholder (the recipes themselves stay).

### Backing up the database

Back the database up to another machine. SQLite's backup function makes a
consistent copy while the application runs; the `sqlite3` command-line tool
is not installed on the device or in the image, but Python is:

1. Copy the database out of the container to the device:

   ```
   mkdir -p backups
   docker compose exec recipebook python -c "import sqlite3; source = sqlite3.connect('/app/data/app.db'); target = sqlite3.connect('/tmp/app-backup.db'); source.backup(target); target.close(); source.close()"
   docker compose cp recipebook:/tmp/app-backup.db backups/app-backup.db
   ```

2. Copy `backups/app-backup.db` to another machine and keep it there.
3. Delete both local copies — the one on the device and the one left in the
   container:

   ```
   rm backups/app-backup.db
   docker compose exec recipebook rm /tmp/app-backup.db
   ```

   The backup holds the password hashes of all accounts, so keep it private
   like the database itself. Repeat the backup as often as you need.

To restore: stop the stack (`docker compose down`), replace `data/app.db` with
the backup file, and start again (`docker compose up -d`). Pending migrations
run at the start, so a backup from an older release is brought up to date.

### Updates and rollback

**Updates.** System: `sudo apt update && sudo apt full-upgrade`, and reboot
after kernel or Docker updates (see Troubleshooting); the containers come back
by themselves (`restart: unless-stopped`). Application: `git pull` and
`docker compose up -d --build` — pending migrations run at the start; then
`docker compose up -d --no-deps --force-recreate caddy`, because a running
Caddy keeps the old `Caddyfile` when `git pull` replaces it. Caddy image:
`docker compose pull caddy` fetches a new `caddy:2-alpine` (the application
image is built on the device and has no registry), `docker compose up -d`
applies it.

**Rollback.** Close ports 80 and 443 in the router, check out the previous
release and rebuild:

```
git checkout <previous-release>
docker compose up -d --build --remove-orphans
docker compose up -d --no-deps --force-recreate caddy
```

Then check `http://localhost:8090/health` over the SSH tunnel and open the
ports again. This release needs no undone migration; a rollback over a release
that migrated the database needs a data copy restored (see the migration
section above).

### Troubleshooting

**Container does not start after a system update (`Unable to enable DNAT rule`).**
If the kernel or Docker was upgraded (e.g. `pacman -Syu` on Arch Linux ARM)
and the device was not rebooted, the kernel modules Docker needs for port
forwarding may no longer be loadable, because the modules of the still-running
kernel have been replaced. Starting the container then fails with
`failed to set up container networking: ... Unable to enable DNAT rule`, and
Docker does not retry it on the next boot. Containers using host networking are
not affected, which makes this easy to miss. Reboot the device right after
kernel or Docker upgrades; if the container is still down after the reboot,
recreate it:

```
docker compose up -d --force-recreate
```

## Documentation

- Contribution workflow: [CONTRIBUTING.md](CONTRIBUTING.md)
- Architecture: [docs/arc42/arc42-template.adoc](docs/arc42/arc42-template.adoc)
- Architecture Decision Records: [docs/adr](docs/adr)
