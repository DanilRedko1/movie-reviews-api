# Movie Reviews API

REST API for a shared catalogue of movies and their reviews. Node 24, Express 5, TypeScript, MongoDB (Mongoose), Zod, Swagger. The full specification is in [docs/SPEC.md](docs/SPEC.md).

## Prerequisites

- Node 24
- Docker, for a local MongoDB

## Setup

```
npm install
cp .env.example .env
```

Then edit `.env` and set `ACCESS_TOKEN_SECRET` and `REFRESH_TOKEN_SECRET`. Generate each one separately with `openssl rand -hex 64`; they must differ and be at least 32 characters.

```
docker compose up -d
npm run dev
```

## Environment

| Variable | Default | Notes |
|---|---|---|
| `NODE_ENV` | `development` | `development`, `test` or `production` |
| `PORT` | `3000` | |
| `MONGODB_URI` | required | `mongodb://` or `mongodb+srv://` |
| `ACCESS_TOKEN_SECRET` | required | At least 32 characters; differs from the refresh secret |
| `REFRESH_TOKEN_SECRET` | required | At least 32 characters |
| `ACCESS_TOKEN_TTL` | `15m` | Number plus `ms`, `s`, `m`, `h` or `d` |
| `REFRESH_TOKEN_TTL` | `7d` | Same format |
| `BCRYPT_ROUNDS` | `10` | 4 to 15; at least 10 unless `NODE_ENV=test` |
| `AUTH_RATE_LIMIT_MAX` | `10` | Attempts per IP per 15 minutes on register, login and refresh |

## Scripts

| Script | Purpose |
|---|---|
| `npm run dev` | Start with auto-reload, reading `.env` |
| `npm run build` | Compile to `dist/` |
| `npm start` | Run the compiled server |
| `npm run typecheck` | Type-check source and tests |
| `npm run lint` | ESLint |
| `npm test` | All tests |
| `npm run test:unit` / `test:integration` / `test:api` | One test layer |
| `npm run test:coverage` | All tests with coverage |

Tests use a disposable in-memory MongoDB. The first run downloads a MongoDB binary, which needs network and takes about a minute.

## Admin

Create the first admin by setting `ADMIN_EMAIL`, `ADMIN_PASSWORD` and `ADMIN_NAME` (in `.env` or the shell; same rules as registration) and running `npm run seed:admin`. It creates the account, or promotes an existing user without changing their password; running it again changes nothing. The server does not read these variables.

Further admins are made through `PATCH /users/:id/role` with `{ "role": "admin" }`, by an admin. Role changes apply at once to tokens already issued. An admin cannot change their own role.

## API docs

Swagger UI: http://localhost:3000/api-docs. Raw OpenAPI document: http://localhost:3000/api-docs.json.
