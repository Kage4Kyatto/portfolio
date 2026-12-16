# Architecture Notes

## Runtime Model

Express is the production runtime. An optional PHP runtime serves the same static pages but has separate API and storage behavior.

- Node runtime:
  - Serves frontend with Express static middleware
  - Uses Express routes under `/api` from `backend/node/routes/`
  - Uses PostgreSQL in production and local JSON storage in development
  - Typical local URL: `http://localhost:3000`
- Optional PHP runtime:
  - Serves frontend from `public/` and uses `public/api/*.php`
  - Uses local JSON storage under `backend/php/data/`
  - Typical local URL: `http://localhost:8000`

In addition, the repository now includes standalone framework modules:

- React frontend module:
  - Path: `frontend/react-app/`
  - Runs on Vite dev server (default `http://localhost:5173`)
  - Builds to `frontend/react-app/dist` and is served by Express at `/app`
- Fastify backend module:
  - Path: `backend/fastify/`
  - Runs as independent API service (default `http://localhost:4001`)

## API Compatibility

Contact form submission supports both runtimes via endpoint fallback in `public/assets/js/pages/contact.js`:

1. Try `POST /api/contact` (Node route)
2. Fallback to `POST /api/contact.php` (PHP route)

The Node endpoint stores messages and queues optional email notifications. The PHP endpoint has separate storage and notification handling. Fastify's `/contact` is a standalone framework example and does not persist messages, so it is not used as a contact-form fallback.

React dashboard checks use Vite bridge proxies during development:

- `/bridge/fastify/*`
- `/bridge/node/*`
- `/bridge/php/*`

## Backend Layout

- `backend/node/controllers/`: Node route handlers
- `backend/node/routes/`: Node route definitions
- `backend/node/middleware/`: Node auth middleware
- `backend/fastify/src/`: Fastify framework service routes
- `backend/php/bootstrap.php`: shared PHP helpers
- `backend/php/data/`: JSON persistence for messages and rate-limits

## Test Layout

- `tests/unit/`: fast unit-level checks for utilities, middleware, and focused helpers
- `tests/integration/`: API and runtime-contract tests that exercise the Node app end to end
- `tests/e2e/`: browser-driven Playwright flows for the public site and admin dashboard

## Frontend Layout

- `public/*.html`: static pages
- `public/assets/css/`: shared styling
- `public/assets/js/core/`: shared scripts
- `public/assets/js/pages/`: page-specific logic
- `frontend/react-app/src/`: React + Vite frontend framework module
