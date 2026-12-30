# Deploying CafeSync on a VPS

Any Linux server with 2 GB RAM (add swap if the build runs out of memory), a domain name pointing at
it, and Docker works. These steps assume Ubuntu 24.04.

## 1. Prepare the server

```bash
sudo apt update && sudo apt install -y nginx certbot python3-certbot-nginx
curl -fsSL https://get.docker.com | sudo sh
sudo ufw allow OpenSSH && sudo ufw allow 'Nginx Full' && sudo ufw enable
```

Copy the project to `/opt/cafeos` (git clone, or `scp` without `node_modules`, `.next`, `.data` and `.env*`).

On a server that already runs other projects, first check what is taken with `sudo ss -ltnp` and pick a free
`HTTP_PORT`. Nginx, Docker and the firewall are probably set up already: don't reinstall or reset them.
Never run the root `docker-compose.yml` on a server; it is for development only.

## 2. Settings

```bash
cd /opt/cafeos
cp docker/env.example docker/.env
chmod 600 docker/.env
nano docker/.env          # APP_URL and the secrets (openssl rand -hex 24 for each)
```

## 3. Start

```bash
docker compose -f docker/compose.prod.yml --env-file docker/.env up -d --build
curl http://127.0.0.1:3000/api/health      # {"status":"ok","db":true}
```

Create the plans and your own admin account (no demo data):

```bash
read -rs ADMIN_PW
docker compose -f docker/compose.prod.yml --env-file docker/.env run --rm \
  -e SEED_ADMIN_EMAIL=you@yourdomain.in -e SEED_ADMIN_PASSWORD="$ADMIN_PW" \
  migrate npm run db:seed
```

The Compose files set `SEED_DEMO=false`, so this creates only the plans and your admin, never the demo cafés.

## 4. Nginx and HTTPS

```bash
sudo cp docker/nginx.conf /etc/nginx/sites-available/cafeos
sudo nano /etc/nginx/sites-available/cafeos       # your domain
sudo ln -s /etc/nginx/sites-available/cafeos /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d cafe.yourdomain.in        # renews by itself
```

HTTPS is required: logins, "install app", offline menu and location checks do not work without it.

## 5. Backups

```bash
chmod +x docker/backup.sh && sudo docker/backup.sh
sudo crontab -e     # 30 2 * * * /opt/cafeos/docker/backup.sh
```

Copy `/var/backups/cafeos` and `docker/.env` somewhere off the server. To restore:

```bash
C="docker compose -f docker/compose.prod.yml --env-file docker/.env"
$C stop app
$C exec -T postgres pg_restore -U postgres -d cafeos --clean --if-exists < db-DATE.dump
$C start app
$C exec -T app tar -C /data -xzf - < uploads-DATE.tar.gz
```

Test a restore once before you rely on it.

## Updating

```bash
cd /opt/cafeos && git pull        # or copy the new files
sudo docker/backup.sh
docker compose -f docker/compose.prod.yml --env-file docker/.env up -d --build
```

## Changing the domain

The address is built into the pages and QR codes. After changing `APP_URL`, run the same `up -d --build`
command again, update the Nginx `server_name`, run certbot, and reprint the QR codes.

## Check after deploying

```bash
curl https://cafe.yourdomain.in/api/health          # {"status":"ok","db":true}
sudo ss -ltnp | grep 3000                           # must show 127.0.0.1, not 0.0.0.0
```

Then sign in, upload a menu photo, scan a table QR on a phone and place one order.

## Before taking real customers

- **Messages:** set `NOTIFY_WEBHOOK_URL`. Without it OTP codes are not delivered, so café
  registration and table booking cannot be completed.
- **Payments:** each café adds its own Razorpay keys in Settings and points a Razorpay webhook at the
  address shown there. Make one small real payment and refund it before going live.
- **Printing:** install `print-agent/` on each café's counter PC (see its README) and run a test print.
- **Legal:** have `/terms` and `/privacy` reviewed, and ask your accountant to check the GST setup.
- **Logs:** `docker compose -f docker/compose.prod.yml logs -f app` — one JSON object per line.
  To send errors to Sentry, hook it in `src/instrumentation.ts`.
- **Scaling:** run one app container. Rate limits are kept in memory, so several containers would each
  count separately.

## One server, many projects

A "VM" (virtual machine, also called a VPS or cloud server) is one rented computer in a data centre. You do **not** need one
per project. One decent server (4 GB RAM to start) can run CafeSync and your next projects together.

How it fits together:

| Piece | Shared or separate? | Why |
|---|---|---|
| The server and Docker | Shared | You pay once. |
| **One PostgreSQL** | Shared | One program to back up, update and monitor. |
| **A database + login users per project** | **Separate** | CafeSync can never read another project's data, and a bug in one cannot damage another. |
| Nginx | Shared | One server block per domain, forwarding to that project's own port. |
| Each project's app container | Separate | Deploy, restart or roll back one without touching the others. |
| Port | Separate | CafeSync `3000`, next project `3001`, and so on (`HTTP_PORT` in `docker/.env`). |

### Set it up

1. **Install PostgreSQL once** on the server (`sudo apt install postgresql`), or run one Postgres container. Do not publish its port to the internet.
2. **Create CafeSync's database and users inside it:**
   ```bash
   PGHOST=127.0.0.1 PGUSER=postgres PGPASSWORD='<postgres password>' \
   CAFEOS_ADMIN_PASSWORD='<new long password>' CAFEOS_APP_PASSWORD='<another long password>' \
   sh docker/shared-db-setup.sh
   ```
   It skips anything that already exists, so it is safe to run again. The `postgres` password is used only for that command and is never saved.
   With the `ufw` firewall on, also let the containers (not the internet) reach it:
   `sudo ufw allow from 172.16.0.0/12 to any port 5432 proto tcp`
3. **Fill `docker/.env`** from `docker/env.example`: the two CafeSync passwords above, `DB_HOST` (`host.docker.internal` if Postgres is on the server itself), `DB_PORT`, and `HTTP_PORT`.
   If Postgres only listens on `127.0.0.1`, also add `listen_addresses = '*'` in `postgresql.conf` and one line in `pg_hba.conf` allowing `172.16.0.0/12` (Docker's address range) to log in with `scram-sha-256`. Keep the firewall closed on port 5432.
4. **Start only the app:**
   ```bash
   docker compose -f docker/compose.shared.yml --env-file docker/.env up -d --build
   ```
5. **Nginx:** use `docker/nginx.shared.conf` as the pattern, one block per domain.
6. **A new project later:** give it its own database and users the same way (copy `shared-db-setup.sh`, change the names), its own port, its own Nginx block. Nothing in CafeSync changes.

### Backups with a shared Postgres

Back up each project's database separately so one can be restored alone:

```bash
pg_dump -U postgres -Fc cafeos > /var/backups/cafeos-$(date +%F).dump
pg_dump -U postgres -Fc <next project db> > /var/backups/<project>-$(date +%F).dump
```

For CafeSync, `COMPOSE=compose.shared.yml docker/backup.sh` saves both the database and the uploaded files
(it needs `pg_dump` on the server: `sudo apt install postgresql-client`). Copy the files off the server too.

### When to split later

Move a project to its own server when it needs more resources than the others can spare, when a client demands their data live separately, or when one project's traffic slows the rest. Because each project already has its own database, moving it is a `pg_dump` and a restore.
