# Deployment Notes

This document centralizes deployment-related guidance and points to root deployment config files.

## Deployment Config Files

These files intentionally stay at the repository root because hosting platforms discover them there:

- `render.yaml` (Render config)
- `railway.json` (Railway config)

## Render

The included `render.yaml` configures a Node.js service. It does not create a PostgreSQL database.

1. Create a PostgreSQL database with your provider and copy its connection URL.
2. Deploy the repository using the included Render Blueprint.
3. Set the required service variables:
   - `ADMIN_USER`
   - Either `ADMIN_PASS` or `ADMIN_PASS_HASH`
   - `SITE_BASE_URL` as the deployed site's origin, for example `https://portfolio.example.net`
   - `PORTFOLIO_DATABASE_URL` as the PostgreSQL connection URL
4. Configure notification delivery if needed:
   - `CONTACT_NOTIFY_TO`
   - `CONTACT_NOTIFY_FROM`
   - `RESEND_API_KEY`

The service generates `ADMIN_SESSION_SECRET`. Keep database credentials and mail API keys in the provider's secret environment-variable settings, not in the repository.

## Railway

The Railway start command runs the Node.js service. Configure:

- `NODE_ENV=production`
- `ADMIN_USER` and either `ADMIN_PASS` or `ADMIN_PASS_HASH`
- `ADMIN_SESSION_SECRET`
- `SITE_BASE_URL` as the deployed site's origin
- `PORTFOLIO_DATABASE_URL` as a PostgreSQL connection URL
- Optional notification settings: `CONTACT_NOTIFY_TO`, `CONTACT_NOTIFY_FROM`, and `RESEND_API_KEY`

GitHub Pages can host only the static files; it cannot run the PHP or Node APIs. Contact submission, admin authentication, and runtime-backed features need a PHP or Node deployment. The GitHub Pages project URL also has a `/portfolio` path prefix, so verify asset, navigation, canonical, and sitemap URLs before using it as the production deployment.

## Local Validation Before Deploy

- Install dependencies: `npm ci`
- Syntax checks: `npm run lint`
- Tests: `npm test`
- Full Node/React verification: `npm run verify:all`
- Browser tests: `npm run test:e2e`
