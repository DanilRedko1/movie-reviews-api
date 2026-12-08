# Movie Reviews REST API — Specification

## Context

Course assignment "מטלה 1 — פיתוח מערכת Movie Reviews": build a REST API for movies and reviews with
Node.js, Express, TypeScript, MongoDB/Mongoose, JWT users, Swagger docs, and Unit + Integration + API
tests written TDD-style, in a public GitHub repo. The assignment leaves many details open on purpose and
asks us to decide them sensibly. The decisions below are made against the course's *Full Stack AI Project
Rulebook* (R01–R24) and the course guide, so every choice has a rule and a piece of evidence behind it.

### Decisions (team)
| Topic | Choice |
|---|---|
| Scope | Assignment 1 only: the REST API. No AI features, no AI roadmap. R09–R22 marked not applicable. |
| Permissions | Public read. Signed-in users create movies and reviews. Only the creator or an admin may edit/delete. Creator ID stored on every movie and review. |
| Deliverable | Write the spec into the repo, then build the API test-first. |

### Decisions (left open by the assignment)
| Topic | Choice | Why |
|---|---|---|
| Reviews per user | One review per user per movie, enforced by a unique index | Keeps the average honest; demonstrates R04 |
| Rating scale | Integer 1–5 | Simple, exact fixtures |
| Rating + count | Computed by MongoDB aggregation on read, never stored | Always exact, no drift, no transaction needed (rulebook table: "authorized database aggregation") |
| Genre | `genres: string[]` (1–5), filter by one | Real movies have several |
| Duplicate movies | `(title, releaseYear)` unique, case-insensitive | R04 |
| Edit verb | `PATCH` (partial update) only | One verb, clear semantics |
| Auth header | `Authorization: Bearer <token>` | Slides show `JWT <token>`; the course guide says use the standard Bearer scheme, and Swagger's Authorize button sends Bearer |
| Refresh tokens | Array on the user document (course pattern), stored as SHA-256 digests, max 5 devices | Course pattern plus guide's "protected token digests" |
| Role lookup | `authenticate` loads the user's role from the DB on each request | Role changes and deleted users take effect at once |
| Deleting a movie | Also deletes its reviews | No orphaned reviews |
| Test database | `mongodb-memory-server` | Disposable, no install, works in CI (R07) |

---

## 1. Feature brief (R01)

- **User:** movie fans (anonymous readers, registered contributors) and administrators.
- **Problem:** keep a shared catalogue of movies and let people rate and review them.
- **Input:** JSON over HTTP. **Output:** JSON DTOs; errors in one fixed shape.
- **Permitted data:** all movies and reviews are public to read. A user's email is returned only to that
  user and to an admin changing their role; password hashes and refresh token digests never leave the server.
- **Computation:** deterministic code only (no model, no retrieval).
- **Success example:** signed-in user posts `{ "rating": 4, "text": "Tight plot" }` to
  `/movies/{id}/reviews` → `201` with the review; `GET /movies/{id}` now shows `reviewCount: 1`,
  `averageRating: 4`.
- **Failure example:** the same user posts a second review for that movie → `409 CONFLICT`; storage is
  unchanged (still one review, average 4). An anonymous caller gets `401`.
- **Success measures:** every test green; coverage ≥ 85% lines / 80% branches; every row of the
  authorization matrix tested for authorized, anonymous and wrong-user callers; every route present in Swagger.
- **Budgets:** request body ≤ 10 kB, page size ≤ 100, full test suite under 60 s.

## 2. Stack

| Concern | Choice |
|---|---|
| Runtime / framework | Node 24, Express 5, TypeScript (strict), CommonJS output |
| Database | MongoDB via Mongoose |
| Validation | Zod (named in the course) for env, body, params, query, and response DTO schemas |
| Auth | `jsonwebtoken` (HS256), `bcrypt` |
| Docs | `swagger-jsdoc` + `swagger-ui-express` |
| Tests | Jest + `ts-jest` + Supertest + `mongodb-memory-server` |
| Abuse limit | `express-rate-limit` on `/auth/*` |
| Dev | `tsx watch`, ESLint (typescript-eslint), Docker Compose for a local MongoDB |
| CI | GitHub Actions: lint → typecheck → build → tests with coverage |

Install latest stable majors and check APIs against the installed package docs, not memory.

## 3. Architecture (separation of responsibilities)

Request path: **route → middleware (rate limit, authenticate, validate) → controller → service → model**.

| Layer | Owns | Never does |
|---|---|---|
| Route | Path, method, middleware chain, `@openapi` doc block | Logic |
| Controller | Read validated input, call one service function, map result to status + DTO | Queries, permission rules |
| Service | Use-case rules, ownership checks, coordination | Touch `req`/`res` |
| Model | Mongoose schema, indexes, storage invariants | HTTP concerns |
| Middleware | Cross-cutting: auth, validation, errors | Business rules |

```
src/
  server.ts            connectDb + listen + graceful shutdown (the only file that listens)
  app.ts               createApp(overrides?) → Express: parsers, routes, swagger, 404, error handler
  db.ts                connectDb(uri) / disconnectDb()
  config/env.ts        Zod-parsed environment, fails fast on bad config
  routes/              auth, users, movies, reviews
  controllers/         auth, users, movies, reviews
  services/            auth, token, users, movies, reviews, policy (pure canModify)
  models/              user, movie, review
  schemas/             Zod request schemas + response DTO schemas
  dto/mappers.ts       toUserDto / toMovieDto / toReviewDto
  middleware/          authenticate, requireRole, validate, rateLimit, errorHandler
  errors/AppError.ts   code + HTTP status + details
  docs/swagger.ts      swagger-jsdoc options; components generated from the Zod schemas
  scripts/seedAdmin.ts
  types/express.d.ts   req.user typing
tests/
  helpers/             globalSetup, globalTeardown, env, db, factories
  unit/  integration/  api/
docs/SPEC.md  docs/RELEASE.md  tasks/todo.md  requests.http  README.md
.github/workflows/ci.yml  docker-compose.yml  .env.example  .gitignore
package.json  tsconfig.json  tsconfig.build.json  jest.config.js  eslint.config.mjs
```

Notes for the build:
- `createApp()` is synchronous and does not connect to the database; tests call `connectDb()` then
  `createApp()` and hand the app to Supertest with no port (R07).
- Express 5 makes `req.query` read-only, so `validate` stores parsed input on `res.locals.input`.
- Express 5 forwards rejected promises to the error handler, so no async wrapper is needed.
- No generic base controller up front. Extract shared handlers only after tests exist and real
  duplication shows (R08).
- `jest.config.js` (not `.ts`) to avoid a `ts-node` dependency.

## 4. Data model

**User**
| Field | Rules |
|---|---|
| `email` | required, trimmed, lower-cased, ≤ 254, **unique index** |
| `name` | required, 1–50 |
| `passwordHash` | bcrypt, `select: false` |
| `role` | `'user'` \| `'admin'`, default `'user'`, never writable from registration |
| `refreshTokenHashes` | `string[]` of SHA-256 digests, `select: false`, capped at 5 |
| timestamps | `createdAt`, `updatedAt` |

**Movie**
| Field | Rules |
|---|---|
| `title` | required, trimmed, 1–200 |
| `releaseYear` | required, integer, 1888 … current year + 5 |
| `genres` | required, 1–5 strings (1–30 chars), lower-cased, de-duplicated |
| `director` | required, 1–100 |
| `actors` | 0–30 strings (1–100 chars), default `[]` |
| `description` | 0–2000, default `''` |
| `createdBy` | ObjectId → User, set by the server from the session, immutable |
| timestamps | |
| Index | **unique** `{ title: 1, releaseYear: 1 }` with collation `{ locale: 'en', strength: 2 }` |

**Review**
| Field | Rules |
|---|---|
| `movie` | ObjectId → Movie, required, immutable |
| `author` | ObjectId → User, set by the server from the session, immutable |
| `rating` | required, integer 1–5 |
| `text` | required, trimmed, 1–2000 |
| timestamps | |
| Index | **unique** `{ movie: 1, author: 1 }` (also serves "reviews by movie") |

**Derived, not stored:** `reviewCount` and `averageRating` come from one aggregation
(`$match` movie IDs → `$group` with `$sum` and `$avg`) in `getRatingStats(movieIds)`, used by both the
movie list and movie detail. `averageRating` is rounded to 2 decimals and is `null` when there are no reviews.

## 5. API contract (R02)

Base URL `/`. JSON only. IDs are 24-hex strings, exposed as `id`. Lists return
`{ items, page, limit, total }`.

| Method | Path | Auth | Success | Errors |
|---|---|---|---|---|
| POST | `/auth/register` | public | 201 user | 400, 409 email taken, 429 |
| POST | `/auth/login` | public | 200 `{ accessToken, refreshToken, user }` | 400, 401, 429 |
| POST | `/auth/refresh` | refresh token in body | 200 `{ accessToken, refreshToken }` | 400, 401, 429 |
| POST | `/auth/logout` | refresh token in body | 204 | 400, 401 |
| GET | `/users/me` | user | 200 user | 401 |
| PATCH | `/users/:id/role` | admin | 200 user | 400, 401, 403, 404 |
| GET | `/movies` | public | 200 page of movies with rating stats | 400 |
| GET | `/movies/:id` | public | 200 movie + `reviewCount` + `averageRating` | 400, 404 |
| POST | `/movies` | user | 201 movie | 400, 401, 409 duplicate |
| PATCH | `/movies/:id` | owner or admin | 200 movie | 400, 401, 403, 404, 409 |
| DELETE | `/movies/:id` | owner or admin | 204 (reviews removed too) | 400, 401, 403, 404 |
| GET | `/movies/:movieId/reviews` | public | 200 page of reviews | 400, 404 |
| POST | `/movies/:movieId/reviews` | user | 201 review | 400, 401, 404, 409 already reviewed |
| GET | `/reviews/:id` | public | 200 review | 400, 404 |
| PATCH | `/reviews/:id` | owner or admin | 200 review (`rating`, `text` only) | 400, 401, 403, 404 |
| DELETE | `/reviews/:id` | owner or admin | 204 | 400, 401, 403, 404 |
| GET | `/api-docs`, `/api-docs.json` | public | Swagger UI / OpenAPI JSON | |

**Movie search (`GET /movies`)** — all optional: `q` (case-insensitive substring of title, regex-escaped,
≤ 100), `genre`, `year`, `director`, `actor`, `sort` ∈ `title | releaseYear | createdAt`,
`order` ∈ `asc | desc` (default `createdAt desc`, `_id` tiebreak), `page` ≥ 1 (default 1),
`limit` 1–100 (default 20).

**DTOs**
- User: `{ id, email, name, role, createdAt }`
- Movie: `{ id, title, releaseYear, genres, director, actors, description, createdBy, reviewCount, averageRating, createdAt, updatedAt }`
- Review: `{ id, movieId, author: { id, name }, rating, text, createdAt, updatedAt }`

**Error shape (every failure)**
```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Request validation failed",
             "details": [{ "path": "rating", "message": "Must be an integer between 1 and 5" }] } }
```

| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Bad body/params/query, unknown field, malformed ID, malformed JSON |
| 401 | `UNAUTHENTICATED` / `TOKEN_EXPIRED` | Missing, invalid or expired token; bad credentials; token reuse |
| 403 | `FORBIDDEN` | Signed in but not the owner / not an admin |
| 404 | `NOT_FOUND` | Missing resource or unknown route |
| 409 | `CONFLICT` | Duplicate email, duplicate movie, second review of the same movie |
| 413 | `PAYLOAD_TOO_LARGE` | Body over 10 kB |
| 429 | `RATE_LIMITED` | Too many auth attempts |
| 500 | `INTERNAL_ERROR` | Anything unexpected; details logged server-side only |

One central error handler after the routes maps `AppError`, `ZodError`, Mongo duplicate key (11000),
Mongoose cast/validation errors and body-parser errors to this shape.

## 6. Credentials and sessions (R06)

- **Passwords:** 8–72 bytes (bcrypt's limit), hashed with bcrypt, cost from `BCRYPT_ROUNDS` (≥ 10 outside
  tests). Login failure returns the same `401` for unknown email and wrong password.
- **Tokens:** HS256 pinned at verification, with issuer and audience checked. Separate secrets for access
  and refresh. Claims: `sub`, `type` (`access` | `refresh`), `iss`, `aud`, `exp`; refresh adds a random `jti`
  so two tokens issued in the same second differ.
- **Lifetimes:** access 15 min, refresh 7 days (env-configurable).
- **Login:** issue a pair, push the refresh digest onto the user (`$push` with `$slice: -5`).
- **Refresh (rotation):** one atomic `findOneAndUpdate` that matches the user *and* the old digest and
  replaces it in place with the new digest. A stale token cannot mint two successors.
- **Reuse:** a valid refresh JWT whose digest is no longer stored means reuse → clear all of that user's
  refresh tokens and return `401`. Two concurrent refreshes with one token: exactly one wins, the loser
  triggers this revocation. This is the documented policy.
- **Logout:** remove the presented refresh digest → `204`. If it was not stored, treat as reuse.
  Already-issued access tokens stay valid until they expire (≤ 15 min); documented limitation.
- **Secrets:** only in `.env` (git-ignored), `.env.example` checked in. Tokens, passwords and hashes never
  appear in responses or logs.
- **Rate limit:** `/auth/register`, `/auth/login`, `/auth/refresh` limited per IP (default 10 per 15 min).
- **First admin:** `npm run seed:admin` reads `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_NAME`.
  Further admins via `PATCH /users/:id/role`; an admin cannot change their own role.

## 7. Authorization matrix (R05)

Identity always comes from the verified access token, never from the body.

| Action | Anonymous | Signed-in, not owner | Owner | Admin |
|---|---|---|---|---|
| Read movies, movie detail, reviews | ✓ | ✓ | ✓ | ✓ |
| Create movie | 401 | ✓ | — | ✓ |
| Edit / delete movie | 401 | 403 | ✓ | ✓ |
| Create review (one per movie) | 401 | ✓ | — | ✓ |
| Edit / delete review | 401 | 403 | ✓ | ✓ |
| `GET /users/me` | 401 | ✓ | — | ✓ |
| Change a user's role | 401 | 403 | — | ✓ (not own) |

Ownership rule lives in one pure function `canModify(actor, ownerId)` used by the movie and review
services. Missing resource → 404 before the ownership check; wrong user → 403.

## 8. Runtime validation and limits (R03)

- Environment parsed once by Zod at startup; the process exits with a clear message on bad config.
- Every body, params and query object is a **strict** Zod schema: unknown fields are rejected, which is the
  writable-field allowlist. `role`, `createdBy`, `author`, `movie` can never be set by a client.
- `express.json({ limit: '10kb' })`; query strings bounded by the schemas above.
- Search input is regex-escaped; only string query values are accepted (blocks operator injection).

## 9. Consistency and concurrency (R04)

| Invariant | Enforced by | Client sees |
|---|---|---|
| One account per email | unique index | 409 |
| One movie per (title, year) | unique collation index | 409 |
| One review per user per movie | unique compound index | 409 |
| Rating and count always exact | computed by aggregation on read | — |
| Refresh token used once | atomic match-and-replace | 401 on reuse |

No application-level "check then insert" is trusted; the index decides, and the duplicate-key error is
translated to 409. Movie delete removes the movie first, then its reviews; MongoDB transactions are not
used because they need a replica set. Known limit, recorded as a `shortcut:` comment: a review created in
the same instant a movie is deleted could be left orphaned; it is unreachable through movie routes.

## 10. Testing strategy and TDD (R07, R08)

| Layer | Scope | Examples |
|---|---|---|
| **Unit** (`tests/unit`) | Pure code, no DB, no HTTP | Zod schemas; `canModify`; token sign/verify/expiry/type; error mapping (11000 → 409); DTO mappers hide secrets; env parsing |
| **Integration** (`tests/integration`) | Services + Mongoose on a real disposable MongoDB | Unique indexes; `getRatingStats` exact value and denominator from a fixture; refresh rotation atomicity; cascade delete |
| **API** (`tests/api`) | Supertest → Express → DB, full contract | Status codes, error shape, auth, validation, whole workflows |

**Cases that must exist (rulebook evidence)**
- R03: invalid payload → 400; unknown field (`role: "admin"` at register, `createdBy` on a movie) → 400 and
  nothing stored; oversized body → 413.
- R04: two parallel `POST` reviews by one user → exactly one 201 and one 409, one document stored; same for
  duplicate email and duplicate movie.
- R05: for every write endpoint — authorized caller succeeds, anonymous gets 401, another signed-in user
  gets 403, admin succeeds.
- R06: expired access token → 401 `TOKEN_EXPIRED`; refresh success; refresh reuse revokes the family;
  two concurrent refreshes → one 200, one 401; logout then refresh → 401.
- Rejected writes leave storage unchanged (assert the collection after the failure).
- Responses are parsed with the strict DTO schemas, so documented shape and real shape cannot drift and
  no secret field can leak.

**Isolation (R07):** Jest `globalSetup` starts one in-memory MongoDB; each worker uses its own database
name; indexes are built before tests; `beforeEach` clears collections with `deleteMany` (keeps indexes);
factories create exactly the data each test needs; `afterAll` disconnects. Any test file runs alone.
Test config comes from `tests/helpers/env.ts` (dummy secrets, low bcrypt cost), never from `.env`.
Expired-token tests sign an already-expired token instead of sleeping.

**TDD loop per slice (course's top-down order):** failing API test → route + controller + stub service →
failing unit/integration tests for the service → implement to green → refactor with tests passing.
Commit order shows it: `test(...)` commit, then `feat(...)` commit.

**Scripts:** `dev`, `build`, `start`, `typecheck`, `lint`, `test`, `test:unit`, `test:integration`,
`test:api`, `test:coverage`, `seed:admin`. Jest: `testTimeout: 10000`, coverage thresholds 85% lines /
80% branches.

## 11. Swagger

- UI at `/api-docs`, raw document at `/api-docs.json`, OpenAPI 3.1.
- Each route file carries the `@openapi` block for its paths: summary, parameters, request body, every
  success and error response, and `security: bearerAuth` on protected routes.
- `components.schemas` are generated from the Zod request and DTO schemas (`z.toJSONSchema`), so the
  documented shapes are the validated shapes. Verify this call against the installed Zod docs.
- Test: the document lists every method + path in section 5 and the UI page returns 200.

## 12. Rulebook compliance

| Rule | Status | How | Evidence |
|---|---|---|---|
| R01 Workflow first | Applied | Section 1 | `docs/SPEC.md` brief with success + failure example |
| R02 Stable interfaces | Applied | Section 5, layered modules, one error shape | Swagger doc, `requests.http`, API tests parsing strict DTO schemas |
| R03 Runtime validation | Applied | Section 8 | Tests: invalid, unknown-field, oversized |
| R04 Durable invariants | Applied | Section 9 | Duplicate + concurrent-write tests |
| R05 Authorization at resource | Applied | Section 7 | Authorized / anonymous / wrong-user tests per write route |
| R06 Credentials and sessions | Applied | Section 6 | Expiry, reuse, logout, concurrent-refresh tests |
| R07 Independent startup and tests | Applied | `app.ts` vs `server.ts`, disposable DB | Any test file runs alone with test config |
| R08 Contract before refactor | Applied | Three test layers, TDD commit order | CI runs lint, typecheck, build, all tests |
| R09–R16 Model and evaluation | **Not applicable** | No model feature in Assignment 1 | — |
| R17–R22 Retrieval and grounding | **Not applicable** | No retrieval feature | — |
| R23 Stage instrumentation | Not applicable (no provider/retrieval stages) | Server-side logging of 500s only, no secrets | — |
| R24 Bounded release | Applied, light | Tagged release, CI gate | `docs/RELEASE.md`: version, owner, test + coverage result, rollback = revert to previous tag when CI on `main` fails |

## 13. Build sequence

Each milestone ends green (lint, typecheck, build, tests) and is committed before the next starts.

| # | Milestone | Exit evidence |
|---|---|---|
| M0 | **Scaffold and walking skeleton.** `git init`, package and tool config, `.gitignore`, `.env.example`, Docker Compose MongoDB, `docs/SPEC.md` (this specification), `tasks/todo.md`, test harness, `createApp` with error handler, CI workflow | API tests pass for unknown route → 404, malformed JSON → 400, oversized body → 413, all in the error shape |
| M1 | **Config and errors.** Env parsing, `AppError`, error mapping | Unit tests for env and each error mapping |
| M2 | **Auth.** User model, register, login, `authenticate`, refresh rotation, reuse, logout, rate limit, `GET /users/me` | R06 test list green; mass-assignment test green |
| M3 | **Movies.** Model + unique index, create, read, search/filter/paginate, edit, delete, ownership | R05 matrix for movies; duplicate and concurrent-create tests; search tests |
| M4 | **Reviews and ratings.** Model + compound index, nested create/list, get, edit, delete, `getRatingStats` in movie list and detail, cascade on movie delete | Exact average and count from a fixture; concurrent duplicate review test; R05 matrix for reviews |
| M5 | **Roles.** `requireRole`, `seed:admin`, `PATCH /users/:id/role`, admin override on movies and reviews | Admin rows of the matrix green; self-role-change rejected |
| M6 | **Docs and release.** Swagger audit and documentation test, coverage thresholds on, README (setup, run, test, Swagger, demo-video checklist), `requests.http`, `docs/RELEASE.md`, rulebook evidence links | Full verification below passes; tag `v1.0.0` |

Swagger blocks are written with each route in M2–M5; M6 only audits them.

## 14. Verification

1. `npm run lint` → clean.
2. `npm run typecheck` and `npm run build` → no errors.
3. `npm run test:coverage` → all unit, integration and API tests pass; thresholds met; then run one test
   file on its own to prove isolation.
4. `docker compose up -d` → `npm run seed:admin` → `npm run build` → `npm start` (built entry point).
5. In the browser at `http://localhost:3000/api-docs`: register → login → Authorize → create movie →
   post review → `GET /movies/{id}` shows `reviewCount: 1` and the right `averageRating` → second review
   by the same user returns 409 → edit as another user returns 403 → delete as admin returns 204.
6. Final review of the whole diff against this spec and the rulebook table; CI green on GitHub after push.

## 15. Not doing, and risks

**Not doing:** frontend; AI features (summaries, search, RAG, evaluation); deployment; CORS and Helmet
(no browser client yet); email verification, password reset, account deletion, user listing; sorting
movies by rating; stored rating counters; MongoDB transactions; health endpoint; generic base controller;
demo seed data. The demo video is recorded by the team; the README gets a checklist for it.

**Risks**
- `mongodb-memory-server` downloads a MongoDB binary on the first test run (needs network, about a minute).
- `Bearer` replaces the slides' `JWT ` header prefix; switch back with a one-line change if the grader's
  own tests expect `JWT `.
