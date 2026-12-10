# Deployment Notes

This document centralizes deployment-related guidance and points to root deployment config files.

## Deployment Config Files

These files intentionally stay at the repository root because hosting platforms discover them there:

- `render.yaml` (Render config)
- `railway.json` (Railway config)

## Render

The included `render.yaml` configures the Node.js production service. It does not create a PostgreSQL database.

1. Create a PostgreSQL database with your provider and copy its connection URL.
2. Deploy the repository using the included Render Blueprint.
3. Set the required service variables:
   - `ADMIN_USER`
   - Either `ADMIN_PASS` or `ADMIN_PASS_HASH`
   - `PORTFOLIO_DATABASE_URL` or `DATABASE_URL` as the PostgreSQL connection URL
4. Configure notification delivery if needed:
   - `CONTACT_NOTIFY_TO`
   - `CONTACT_NOTIFY_FROM`
   - `RESEND_API_KEY`

The service generates `ADMIN_SESSION_SECRET`. Keep database credentials and mail API keys in the provider's secret environment-variable settings, not in the repository.
Render supplies `RENDER_EXTERNAL_URL` at runtime, which the app uses for canonical, Open Graph, robots, and sitemap URLs unless you set `SITE_BASE_URL` to a custom-domain origin. The Blueprint health check uses `/api/ready` and will fail until PostgreSQL is reachable.

Render's Free web service does not provide durable local file storage. Render's Free PostgreSQL database also expires after 30 days and has no backups, so it is not suitable for this site's durable production data. Use an existing or paid PostgreSQL database and set `PORTFOLIO_DATABASE_URL` in the Render service's secret environment settings. See [Render's free-plan limitations](https://render.com/docs/free).

## Railway

The Railway start command runs the Node.js service. Configure:

- `NODE_ENV=production`
- `ADMIN_USER` and either `ADMIN_PASS` or `ADMIN_PASS_HASH`
- `ADMIN_SESSION_SECRET`
- `SITE_BASE_URL` as the deployed site's origin
- `PORTFOLIO_DATABASE_URL` as a PostgreSQL connection URL
- Optional notification settings: `CONTACT_NOTIFY_TO`, `CONTACT_NOTIFY_FROM`, and `RESEND_API_KEY`

GitHub Pages can host only static files; it cannot run the production API, admin, or PostgreSQL-backed features. Its `/portfolio` project path is also incompatible with the site's current root-relative assets and navigation. Use Render or Railway with the Node service and a separately provisioned PostgreSQL database for the full production application.

## PostgreSQL operations

The Node production service requires PostgreSQL. Provision it with your hosting provider or another managed PostgreSQL provider, then keep the connection URL in the provider's secret environment settings as `PORTFOLIO_DATABASE_URL` or `DATABASE_URL`. The application does not create a database, schedule backups, or retain JSON-file storage across ephemeral deployments.
The notification dead-letter file is also local filesystem storage; export or inspect it before replacing an ephemeral instance, or configure persistent storage if retaining dead letters is required.

Before launch and after schema changes:

1. Confirm `/api/ready` returns HTTP 200; it returns HTTP 503 when configured database storage is unavailable.
2. Confirm the authenticated admin storage status reports `mode: "database"` and `dbReady: true`.
3. Take a database backup using the provider's supported backup feature or PostgreSQL tools. For example:

   ```sh
   pg_dump --format=custom --no-owner --file=portfolio.dump "$PORTFOLIO_DATABASE_URL"
   ```

4. Store encrypted backups separately from the application and database account, and define a retention schedule that fits the site's recovery needs.
5. Test restores periodically against a disposable database. For example:

   ```sh
   createdb portfolio_restore_check
   pg_restore --no-owner --dbname=portfolio_restore_check portfolio.dump
   ```

6. Verify restored contact messages and application tables before considering the restore successful. Never test a restore over the live database.

The commands above require PostgreSQL client tools. Use the provider's documented restore procedure when managed database access does not permit `createdb` or direct `pg_restore`.

## Local Validation Before Deploy

- Install dependencies: `npm ci`
- Syntax checks: `npm run lint`
- Tests: `npm test`
- Full Node/React verification: `npm run verify:all`
- Browser tests: `npm run test:e2e`
