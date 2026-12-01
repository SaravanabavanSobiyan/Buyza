# Local setup

## Requirements

- Node.js 22 (see `.nvmrc`) and npm.
- MongoDB configured as a replica set. Local order transactions will not work
  against a standalone MongoDB server.

## API

```powershell
Set-Location .\server
Copy-Item .env.example .env
```

Edit `server/.env` with a local replica-set `MONGO_URI`. Local JWT secrets can
be left blank; the API generates different random secrets on each run. If you
set them yourself, use distinct random values of at least 32 characters. Keep
the `.env` file untracked.
Then run:

```powershell
npm ci
npm run seed
npm run dev
```

The seed command only loads catalog and shipping data in development; it never
creates or modifies users. To create the initial admin, run
`npm run create-admin -- --email owner@example.com --name "Shop Owner"` in a
real terminal and enter a unique password at the hidden prompt. Do not pass a
password as a command-line argument or store one in `.env`.

## Client

In another PowerShell window:

```powershell
Set-Location .\client
Copy-Item .env.example .env
npm ci
npm run dev
```

Set `VITE_API_URL` if the API is not available at the Vite `/api` proxy. All
`VITE_` values are public and are included in the built JavaScript.

## Checks

From `server`:

```powershell
npm run lint
npm run test:ci
```

From `client`:

```powershell
npm run lint
npm test
npm run build
```

The server test command starts one in-memory MongoDB replica set and isolates
each suite in its own database.
