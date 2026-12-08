# Movie Reviews API

A REST API for a shared catalogue of movies and their reviews. Anyone can read. Signed-in users add movies and rate and review them. Only the creator of a movie or review, or an admin, can change or delete it.

Stack: Node 24, Express 5, TypeScript (strict), MongoDB with Mongoose, Zod for validation, JWT access and refresh tokens, Swagger (OpenAPI 3.1), Jest and Supertest for tests.

Documents: [docs/SPEC.md](docs/SPEC.md) is the specification, [docs/RELEASE.md](docs/RELEASE.md) is the release record.

## Quick start

Prerequisites: Node 24 and Docker (for a local MongoDB).

1. Install dependencies:
   ```
   npm install
   ```
2. Create your environment file and generate two different secrets (run the second command twice and paste one value into each variable):
   ```
   cp .env.example .env
   openssl rand -hex 64
   ```
   Set `ACCESS_TOKEN_SECRET` and `REFRESH_TOKEN_SECRET` in `.env`. For the admin account also set `ADMIN_EMAIL`, `ADMIN_PASSWORD` (8 to 72 bytes) and `ADMIN_NAME`.
3. Start MongoDB:
   ```
   docker compose up -d
   ```
4. Create the first admin (safe to run again; it changes nothing the second time):
   ```
   npm run seed:admin
   ```
5. Start the server with auto-reload:
   ```
   npm run dev
   ```

Swagger UI: http://localhost:3000/api-docs. Raw OpenAPI document: http://localhost:3000/api-docs.json.

For a production-style run use `npm run build` and then `npm start`.

## Environment variables

Read from `.env` (git-ignored). The server stops at startup with a readable list if anything is invalid.

| Variable | Default | What it is |
|---|---|---|
| `NODE_ENV` | `development` | `development`, `test` or `production` |
| `PORT` | `3000` | HTTP port |
| `MONGODB_URI` | none (required) | MongoDB connection string, `mongodb://` or `mongodb+srv://` |
| `ACCESS_TOKEN_SECRET` | none (required) | Signs access tokens; at least 32 characters |
| `REFRESH_TOKEN_SECRET` | none (required) | Signs refresh tokens; at least 32 characters; must differ from the access secret |
| `ACCESS_TOKEN_TTL` | `15m` | Access token lifetime (number plus `ms`, `s`, `m`, `h` or `d`) |
| `REFRESH_TOKEN_TTL` | `7d` | Refresh token lifetime, same format |
| `BCRYPT_ROUNDS` | `10` | Password hashing cost, 4 to 15; at least 10 unless `NODE_ENV=test` |
| `AUTH_RATE_LIMIT_MAX` | `10` | Requests per IP per 15 minutes, counted together across register, login and refresh; successful calls count too |
| `ADMIN_EMAIL` | none | Used only by `npm run seed:admin` |
| `ADMIN_PASSWORD` | none | Used only by `npm run seed:admin` |
| `ADMIN_NAME` | none | Used only by `npm run seed:admin` |

## Scripts

| Script | Purpose |
|---|---|
| `npm run dev` | Start with auto-reload, reading `.env` |
| `npm run build` | Compile to `dist/` |
| `npm start` | Run the compiled server (`dist/server.js`) |
| `npm run seed:admin` | Create the first admin from `ADMIN_*`, or promote an existing user |
| `npm run typecheck` | Type-check source and tests |
| `npm run lint` | ESLint |
| `npm test` | All tests |
| `npm run test:unit` | Unit tests only |
| `npm run test:integration` | Integration tests only |
| `npm run test:api` | API tests only |
| `npm run test:coverage` | All tests with coverage and thresholds |

## Testing

Three layers, written test-first:

| Layer | Folder | Covers |
|---|---|---|
| Unit | `tests/unit` | Pure code with no database and no HTTP: Zod schemas, `canModify`, token sign and verify, error mapping, DTO mappers, env parsing, middleware |
| Integration | `tests/integration` | Services and Mongoose against a real disposable MongoDB: unique indexes, rating aggregation, refresh rotation, cascade delete |
| API | `tests/api` | Supertest through Express to the database: status codes, error shape, authorization per route, whole workflows, the Swagger document |

Run everything: `npm test`. Run one layer: `npm run test:unit`, `npm run test:integration` or `npm run test:api`. Run one file alone: `npx jest tests/api/docs.test.ts` (every test file runs on its own).

The tests use `mongodb-memory-server`: one in-memory MongoDB per run, one database per Jest worker, collections cleared between tests. No Docker and no `.env` are needed (test settings are in `tests/helpers/env.ts`). The first run downloads a MongoDB binary, which needs network and takes about a minute.

Coverage: `npm run test:coverage` fails below 85% lines or 80% branches. The HTML report is written to `coverage/lcov-report/index.html` (the folder is git-ignored).

## API overview

Full request and response detail is in Swagger UI. IDs are 24-character hex strings. Lists return `{ items, page, limit, total }`. Send `Authorization: Bearer <accessToken>` on protected routes.

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/auth/register` | public | Create a user |
| POST | `/auth/login` | public | Get an access and a refresh token |
| POST | `/auth/refresh` | refresh token in body | Swap a refresh token for a new pair |
| POST | `/auth/logout` | refresh token in body | Revoke a refresh token |
| GET | `/users/me` | user | The signed-in user |
| PATCH | `/users/:id/role` | admin | Change a user's role (not your own) |
| GET | `/movies` | public | Search, filter, sort and page movies, with `reviewCount` and `averageRating` |
| GET | `/movies/:id` | public | One movie with its rating stats |
| POST | `/movies` | user | Create a movie |
| PATCH | `/movies/:id` | owner or admin | Edit a movie |
| DELETE | `/movies/:id` | owner or admin | Delete a movie and its reviews |
| GET | `/movies/:movieId/reviews` | public | List a movie's reviews |
| POST | `/movies/:movieId/reviews` | user | Review a movie (once per user) |
| GET | `/reviews/:id` | public | One review |
| PATCH | `/reviews/:id` | owner or admin | Edit `rating` or `text` |
| DELETE | `/reviews/:id` | owner or admin | Delete a review |
| GET | `/api-docs`, `/api-docs.json` | public | Swagger UI, OpenAPI JSON |

Every error has one shape. Example (`POST /movies/{id}/reviews` with rating 9):

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [{ "path": "rating", "message": "Must be an integer between 1 and 5" }]
  }
}
```

Codes: `VALIDATION_ERROR` 400, `UNAUTHENTICATED` and `TOKEN_EXPIRED` 401, `FORBIDDEN` 403, `NOT_FOUND` 404, `CONFLICT` 409, `PAYLOAD_TOO_LARGE` 413, `RATE_LIMITED` 429, `INTERNAL_ERROR` 500.

## Who may do what

| Action | Anonymous | Signed in, not owner | Owner | Admin |
|---|---|---|---|---|
| Read movies and reviews | yes | yes | yes | yes |
| Create a movie or review | 401 | yes | n/a | yes |
| Edit or delete a movie or review | 401 | 403 | yes | yes |
| `GET /users/me` | 401 | yes | n/a | yes |
| Change a user's role | 401 | 403 | n/a | yes, not your own |

The first admin comes from `npm run seed:admin`; further admins are made with `PATCH /users/:id/role`.

## Project structure

| Folder | Single responsibility |
|---|---|
| `src/routes` | Paths, methods, middleware chain and the `@openapi` doc blocks; no logic |
| `src/controllers` | Read validated input, call one service function, map the result to a status and DTO |
| `src/services` | Use-case rules, ownership checks, rating aggregation, token handling |
| `src/models` | Mongoose schemas, indexes and storage invariants |
| `src/middleware` | Cross-cutting: authenticate, role check, validate, rate limit, error handler |
| `src/schemas` | Zod request schemas and response DTO schemas |
| `src/dto` | Mappers from documents to response DTOs (no secrets leave here) |
| `src/errors` | `AppError`: code, HTTP status, details |
| `src/config` | Environment parsed and checked once at startup |
| `src/docs` | OpenAPI document built from the route blocks and the Zod schemas |
| `src/scripts` | `seedAdmin.ts` |
| `tests` | `unit`, `integration`, `api`, plus shared `helpers` |
| `docs` | Specification and release record |

`src/app.ts` builds the Express app without listening or connecting; `src/server.ts` is the only file that starts the server.

## Design decisions

- One review per user per movie, enforced by a unique index; a second attempt gets 409.
- `reviewCount` and `averageRating` are computed by a database aggregation on every read and never stored, so they cannot drift. `averageRating` is rounded to 2 decimals and is `null` with no reviews.
- Refresh tokens rotate: each works once and is stored only as a SHA-256 digest. Presenting an already-used token revokes all of that user's refresh tokens.
- The role is read from the database on every request, so a role change or a deleted user takes effect at once, even for tokens already issued.
- Deleting a movie also deletes its reviews.
- Request schemas are strict: unknown fields (for example `role`, `createdBy`, `author`) are rejected with 400.

## Security and operations notes

- Secrets live only in `.env`, which is git-ignored. `.env.example` has no values for them.
- The development MongoDB container is published on loopback only (`127.0.0.1:27017`) and has no authentication, so it must not be exposed to a network.
- Behind a reverse proxy, configure Express `trust proxy`. The app does not set it, so the auth rate limiter would otherwise see every request as coming from the proxy's address and treat all clients as one.
- Logout revokes the refresh token only; an access token already issued stays valid until it expires (15 minutes by default).
- `npm audit --omit=dev` reports 3 moderate advisories (checked on 2026-12-08): `glob` (up to 14.0.5) and `minimatch` (7.0.0 to 11.0.7), both pulled in by `swagger-jsdoc`. The glob pattern in `src/docs/swagger.ts` is a constant built from the source file path, never from request input, so the advisories are not reachable through the API. The only fix npm offers is `npm audit fix --force`, which installs `swagger-jsdoc@6.2.8`, an older version, so it was not applied.

## Demo video checklist

Terminal:

1. `npm run test:coverage`. Show the unit, integration and API suites passing and the coverage summary at the end.
2. Make sure `.env` is set and run `docker compose up -d`, then `npm run seed:admin`, then `npm run dev`.

The auth limit is 10 calls per 15 minutes per IP and the demo uses 5. Restarting the server resets the counter (or raise `AUTH_RATE_LIMIT_MAX` in `.env` for rehearsals).

In Swagger UI at http://localhost:3000/api-docs:

1. `POST /auth/register` as the first user (for example `fan1@example.com`, password `Password123`); see 201.
2. `POST /auth/login` with the same credentials; copy the `accessToken`.
3. Click Authorize, paste the token, confirm.
4. `POST /movies` with a title, year, genres and director; see 201 and copy the movie `id`.
5. `POST /movies/{movieId}/reviews` with `{ "rating": 4, "text": "Tight plot" }`; see 201 and copy the review `id`.
6. `GET /movies/{id}`; see `reviewCount: 1` and `averageRating: 4`.
7. Post the same review again; see 409.
8. Register a second user, log in, click Authorize and paste the new token. `PATCH /reviews/{id}` on the first user's review, using the id from step 5; see 403.
9. Log in as the admin from `seed:admin`, authorize with that token, `DELETE /movies/{id}`; see 204. `GET /movies/{id}` now gives 404.

The same flow as ready-to-send requests is in [requests.http](requests.http) (VS Code REST Client).
