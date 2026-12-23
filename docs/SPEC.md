# Movie Reviews REST API: specification

## Context

This is a REST API for movies and their reviews. It is built with Node.js, Express, TypeScript, MongoDB with Mongoose, JWT users and Swagger documentation. Unit, integration and API tests are written test-first, and the code lives in a public GitHub repository. Where the assignment leaves a detail open, the choice below is made against the course's *Full Stack AI Project Rulebook* (R01–R24), so every choice has a rule and evidence behind it.

### Decisions

| Topic | Choice | Why |
|---|---|---|
| Scope | The REST API only. There are no AI features, so R09–R22 do not apply. | Assignment scope |
| Permissions | Anyone can read. Signed-in users create movies and reviews. Only the creator or an admin can edit or delete. Every movie and review stores its creator's ID. | Least privilege (R05) |
| Reviews per user | One review per user per movie, enforced by a unique index | Keeps the average honest (R04) |
| Rating scale | Integer from 1 to 5 | Simple, exact test data |
| Rating and count | Computed by a MongoDB aggregation on every read and never stored | Always exact; nothing to keep in sync |
| Genre | `genres` is a list of 1 to 5 strings; search filters by one genre | Real movies have several |
| Duplicate movies | `(title, releaseYear)` is unique, ignoring letter case | R04 |
| Edit verb | `PATCH` (partial update) only | One verb with clear meaning |
| Auth header | `Authorization: Bearer <token>` | Standard scheme; Swagger's Authorize button sends it |
| Refresh tokens | Kept on the user document as SHA-256 digests, at most 5 | Raw tokens are never stored |
| Role lookup | `authenticate` reads the role from the database on every request | Role changes and deleted users take effect at once |
| Deleting a movie | Also deletes its reviews | No orphaned reviews |
| IDs | 24 hex characters in any letter case, made lower case during validation | One canonical form, so ownership and self checks compare equal strings |
| Test database | `mongodb-memory-server` | Disposable; nothing to install; works in CI (R07) |

## 1. Feature brief (R01)

- **Users:** movie fans (anonymous readers and registered contributors) and administrators.
- **Problem:** keep a shared catalogue of movies, and let people rate and review them.
- **Input:** JSON over HTTP. **Output:** JSON DTOs; every error has one fixed shape.
- **Permitted data:** all movies and reviews are public to read. A user's email is returned only to that user, and to an admin changing that user's role. Password hashes and refresh-token digests never leave the server.
- **Computation:** deterministic code only (no model and no retrieval).
- **Success example:** a signed-in user posts `{ "rating": 4, "text": "Tight plot" }` to `/movies/{id}/reviews` and gets `201` with the review. `GET /movies/{id}` then shows `reviewCount: 1` and `averageRating: 4`.
- **Failure example:** the same user posts a second review for that movie and gets `409 CONFLICT`. Nothing in the database changes: there is still one review, and the average is still 4. An anonymous caller gets `401`.
- **Success measures:** every test passes. Coverage is at least 85% of lines and 80% of branches. Every row of the authorization matrix is tested for an authorized caller, an anonymous caller and the wrong user. Every route appears in Swagger.
- **Budgets:** a request body is at most 10 kB, a page has at most 100 items, and the full test suite runs in under 60 seconds.

## 2. Stack

| Concern | Choice |
|---|---|
| Runtime and framework | Node 24, Express 5, TypeScript (strict), CommonJS output |
| Database | MongoDB via Mongoose |
| Validation | Zod, for environment variables, body, params, query and response DTO schemas |
| Auth | `jsonwebtoken` (HS256), `bcrypt` |
| Docs | `swagger-jsdoc` and `swagger-ui-express` |
| Tests | Jest, `ts-jest`, Supertest, `mongodb-memory-server` |
| Abuse limit | `express-rate-limit` on register, login and refresh |
| Development | `tsx watch`, ESLint (typescript-eslint), Docker Compose for a local MongoDB |
| CI | GitHub Actions: lint, typecheck, build, then tests with coverage |

## 3. Architecture (separation of responsibilities)

A request goes **route → middleware (rate limit, authenticate, validate) → controller → service → model**.

| Layer | Owns | Never does |
|---|---|---|
| Route | Path, method, middleware chain and the `@openapi` doc block | Logic |
| Controller | Reads validated input, calls one service function, maps the result to a status and a DTO | Queries or permission rules |
| Service | Use-case rules, ownership checks, coordination | Touch `req` or `res` |
| Model | Mongoose schema, indexes, storage invariants | HTTP concerns |
| Middleware | Cross-cutting work: auth, validation, errors | Business rules |

```
src/
  server.ts            connects to the database, listens, shuts down gracefully (the only file that listens)
  app.ts               createApp(options?) builds the Express app: parsers, routes, Swagger, 404, error handler
  db.ts                connectDb(uri) / disconnectDb()
  config/env.ts        environment parsed by Zod; startup fails on bad config
  routes/              auth, users, movies, reviews
  controllers/         auth, users, movies, reviews
  services/            auth, token, users, movies, reviews, ratings, policy (pure canModify)
  models/              user, movie, review
  schemas/             Zod request schemas and response DTO schemas
  dto/mappers.ts       toUserDto / toMovieDto / toReviewDto
  middleware/          authenticate, requireRole, validate, rateLimit, errorHandler
  errors/AppError.ts   code, HTTP status and details
  docs/swagger.ts      the OpenAPI document; components generated from the Zod schemas
  scripts/seedAdmin.ts creates the first admin
  types/express.d.ts   typing for req.user
tests/
  helpers/             globalSetup, globalTeardown, env, db, factories
  unit/  integration/  api/
docs/SPEC.md  docs/RELEASE.md  tasks/todo.md  requests.http  README.md
```

- `createApp()` is synchronous and does not connect to the database. Tests connect first, then hand the app to Supertest without opening a port (R07).
- Express 5 makes `req.query` read-only, so `validate` stores parsed input on `res.locals.input`.
- There is no generic base controller. Shared handlers are extracted only once tests exist and real duplication shows (R08).

## 4. Data model

**User**

| Field | Rules |
|---|---|
| `email` | Required, trimmed, lower-cased, at most 254 characters, **unique index** |
| `name` | Required, 1 to 50 characters |
| `passwordHash` | bcrypt hash, `select: false` |
| `role` | `'user'` or `'admin'`, default `'user'`; registration can never set it |
| `refreshTokenHashes` | List of SHA-256 digests, `select: false`, at most 5 |
| timestamps | `createdAt`, `updatedAt` |

**Movie**

| Field | Rules |
|---|---|
| `title` | Required, trimmed, 1 to 200 characters |
| `releaseYear` | Required integer, from 1888 to the current year plus 5 |
| `genres` | Required, 1 to 5 strings of 1 to 30 characters, lower-cased, without duplicates |
| `director` | Required, 1 to 100 characters |
| `actors` | 0 to 30 strings of 1 to 100 characters, default `[]` |
| `description` | 0 to 2000 characters, default `''` |
| `createdBy` | ObjectId of a User; set by the server from the session; immutable |
| timestamps | |
| Index | **unique** `{ title: 1, releaseYear: 1 }` with collation `{ locale: 'en', strength: 2 }` |

**Review**

| Field | Rules |
|---|---|
| `movie` | ObjectId of a Movie; required; immutable |
| `author` | ObjectId of a User; set by the server from the session; immutable |
| `rating` | Required integer from 1 to 5 |
| `text` | Required, trimmed, 1 to 2000 characters |
| timestamps | |
| Index | **unique** `{ movie: 1, author: 1 }` (it also serves "reviews of a movie") |

**Derived, never stored:** `reviewCount` and `averageRating` come from one aggregation in `getRatingStats(movieIds)`: `$match` on the movie IDs, then `$group` with the count and the integer sum of ratings. Both the movie list and the movie detail use it. `averageRating = round(sum × 100 / count) / 100`, which is two decimals rounded half up. It is `null` when a movie has no reviews.

## 5. API contract (R02)

The base URL is `/`, and every body is JSON. IDs are 24-character hex strings. They are accepted in any letter case, made lower case, and returned as `id`. Lists return `{ items, page, limit, total }`.

| Method | Path | Auth | Success | Errors |
|---|---|---|---|---|
| POST | `/auth/register` | public | 201 user | 400, 409 email taken, 429 |
| POST | `/auth/login` | public | 200 `{ accessToken, refreshToken, user }` | 400, 401, 429 |
| POST | `/auth/refresh` | refresh token in body | 200 `{ accessToken, refreshToken }` | 400, 401, 429 |
| POST | `/auth/logout` | refresh token in body | 204 | 400, 401 |
| GET | `/users/me` | user | 200 user | 401 |
| PATCH | `/users/:id/role` | admin | 200 user | 400, 401, 403, 404 |
| GET | `/movies` | public | 200 page of movies with rating stats | 400 |
| GET | `/movies/:id` | public | 200 movie with `reviewCount` and `averageRating` | 400, 404 |
| POST | `/movies` | user | 201 movie | 400, 401, 409 duplicate |
| PATCH | `/movies/:id` | owner or admin | 200 movie | 400, 401, 403, 404, 409 |
| DELETE | `/movies/:id` | owner or admin | 204 (its reviews are removed too) | 400, 401, 403, 404 |
| GET | `/movies/:movieId/reviews` | public | 200 page of reviews | 400, 404 |
| POST | `/movies/:movieId/reviews` | user | 201 review | 400, 401, 404, 409 already reviewed |
| GET | `/reviews/:id` | public | 200 review | 400, 404 |
| PATCH | `/reviews/:id` | owner or admin | 200 review (`rating` and `text` only) | 400, 401, 403, 404 |
| DELETE | `/reviews/:id` | owner or admin | 204 | 400, 401, 403, 404 |
| GET | `/api-docs`, `/api-docs.json` | public | Swagger UI / OpenAPI JSON | |

**Movie search (`GET /movies`).** Every parameter is optional:

- `q`: case-insensitive substring of the title; regex characters are escaped; at most 100 characters
- `genre`, `year`, `director`, `actor`: filters
- `sort`: one of `title`, `releaseYear`, `createdAt`
- `order`: `asc` or `desc`; the default is `createdAt desc`, with `_id` as the tiebreak
- `page`: 1 or more, default 1
- `limit`: 1 to 100, default 20

Reviews are listed newest first, with `page` and `limit` working the same way.

**DTOs**
- User: `{ id, email, name, role, createdAt }`
- Movie: `{ id, title, releaseYear, genres, director, actors, description, createdBy, reviewCount, averageRating, createdAt, updatedAt }`
- Review: `{ id, movieId, author: { id, name }, rating, text, createdAt, updatedAt }`. If the author's account no longer exists, `author.name` is `"Deleted user"`.

**Error shape (every failure)**
```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Request validation failed",
             "details": [{ "path": "rating", "message": "Must be an integer between 1 and 5" }] } }
```

| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Bad body, params or query; unknown field; malformed ID; malformed JSON; malformed URL encoding |
| 401 | `UNAUTHENTICATED` / `TOKEN_EXPIRED` | Missing or invalid token, bad credentials, token reuse. `TOKEN_EXPIRED` is used only for an expired access token. |
| 403 | `FORBIDDEN` | Signed in, but not the owner or not an admin |
| 404 | `NOT_FOUND` | Missing resource, unknown route, or a resource deleted while it was being updated |
| 409 | `CONFLICT` | Duplicate email, duplicate movie, second review of the same movie |
| 413 | `PAYLOAD_TOO_LARGE` | Body over 10 kB |
| 429 | `RATE_LIMITED` | Too many auth requests |
| 500 | `INTERNAL_ERROR` | Anything unexpected; the details are logged on the server only |

One central error handler, registered after the routes, maps these to the shape above: `AppError`, `ZodError`, MongoDB duplicate key (11000), Mongoose cast, validation and document-not-found errors, body-parser errors, and other framework 4xx errors.

## 6. Credentials and sessions (R06)

- **Passwords:** 8 to 72 bytes (bcrypt's limit), hashed with bcrypt at the cost in `BCRYPT_ROUNDS` (at least 10 outside tests). Login returns the same `401` for an unknown email and for a wrong password.
- **Tokens:** HS256, pinned at verification, with the issuer (`movie-reviews-api`) and audience (`movie-reviews-client`) checked. Access and refresh tokens use separate secrets. Claims are `sub`, `type` (`access` or `refresh`), `iss`, `aud` and `exp`. Refresh tokens also carry a random `jti`, so two tokens issued in the same second still differ.
- **Lifetimes:** access tokens last 15 minutes and refresh tokens 7 days; both can be changed in the environment.
- **Login:** issues a token pair and pushes the refresh digest onto the user (`$push` with `$slice: -5`). A sixth sign-in drops the oldest token.
- **Refresh (rotation):** one atomic `findOneAndUpdate` that matches the user *and* the old digest and replaces it in place with the new one. A stale token cannot produce two successors.
- **Reuse:** a valid refresh JWT whose digest is no longer stored counts as reuse. All of that user's refresh tokens are cleared, and the response is `401`. If two refreshes race with the same token, exactly one wins, and the loser triggers this revocation. This is the documented policy. A dropped sixth-oldest token and a repeated logout trigger it too.
- **Logout:** removes the presented refresh digest and returns `204`. If the digest was not stored, it is treated as reuse. Access tokens already issued stay valid until they expire (at most 15 minutes); this is a documented limitation.
- **Secrets:** only in `.env`, which is git-ignored; `.env.example` is checked in with empty secret values. Tokens, passwords and hashes never appear in responses or logs.
- **Rate limit:** `/auth/register`, `/auth/login` and `/auth/refresh` share one counter per IP, 10 requests per 15 minutes by default. Successful requests count too.
- **First admin:** `npm run seed:admin` reads `ADMIN_EMAIL`, `ADMIN_PASSWORD` and `ADMIN_NAME`, and is safe to run more than once. An existing account is promoted only if `ADMIN_PASSWORD` is its password, because anyone can register an unverified email. Further admins are made with `PATCH /users/:id/role`. An admin cannot change their own role.

## 7. Authorization matrix (R05)

Identity always comes from the verified access token, never from the request body.

| Action | Anonymous | Signed in, not owner | Owner | Admin |
|---|---|---|---|---|
| Read movies, movie detail, reviews | ✓ | ✓ | ✓ | ✓ |
| Create a movie | 401 | ✓ | — | ✓ |
| Edit or delete a movie | 401 | 403 | ✓ | ✓ |
| Create a review (one per movie) | 401 | ✓ | — | ✓ |
| Edit or delete a review | 401 | 403 | ✓ | ✓ |
| `GET /users/me` | 401 | ✓ | — | ✓ |
| Change a user's role | 401 | 403 | — | ✓ (not their own) |

The ownership rule lives in one pure function, `canModify(actor, ownerId)`, used by the movie and review services. A missing resource gives 404 before the ownership check; the wrong user gives 403.

## 8. Runtime validation and limits (R03)

- Environment variables are parsed once by Zod at startup. On bad config, the process exits with a readable list of problems.
- Every body, params and query object that a route reads has a **strict** Zod schema, so unknown fields are rejected. This is the allowlist of writable fields: a client can never set `role`, `createdBy`, `author` or `movie`.
- `express.json({ limit: '10kb' })`. Query strings are bounded by the schemas above.
- Search input is regex-escaped, and only string query values are accepted, which blocks operator injection.

## 9. Consistency and concurrency (R04)

| Invariant | Enforced by | Client sees |
|---|---|---|
| One account per email | Unique index | 409 |
| One movie per (title, year) | Unique index with collation | 409 |
| One review per user per movie | Unique compound index | 409 |
| Rating and count always exact | Computed by aggregation on read | — |
| A refresh token is used once | Atomic match-and-replace | 401 on reuse |

No application-level "check, then insert" is trusted. The index decides, and the duplicate-key error becomes 409.

Deleting a movie removes the movie first, then its reviews. MongoDB transactions are not used, because they need a replica set. The known limit is recorded in a `shortcut:` code comment: a review created at the same moment its movie is deleted could be left orphaned, and it cannot be reached through the movie routes.

## 10. Testing strategy and TDD (R07, R08)

| Layer | Scope | Examples |
|---|---|---|
| **Unit** (`tests/unit`) | Pure code; no database, no HTTP | Zod schemas; `canModify`; token sign, verify, expiry and type; error mapping; DTO mappers hide secrets; env parsing; middleware |
| **Integration** (`tests/integration`) | Services and Mongoose on a real, disposable MongoDB | Unique indexes; `getRatingStats` exact values; atomic refresh rotation; cascade delete |
| **API** (`tests/api`) | Supertest through Express to the database; the full contract | Status codes, error shape, auth, validation, whole workflows, the Swagger document |

**Cases that must exist (rulebook evidence):**

- R03: an invalid payload gives 400. An unknown field (`role: "admin"` at register, `createdBy` on a movie) gives 400 and stores nothing. An oversized body gives 413.
- R04: two parallel review posts by one user give exactly one 201 and one 409, and one stored document. The same holds for a duplicate email and a duplicate movie.
- R05: for every write endpoint, the authorized caller succeeds, an anonymous caller gets 401, another signed-in user gets 403, and an admin succeeds.
- R06: an expired access token gives 401 `TOKEN_EXPIRED`. Refresh succeeds. Reusing a refresh token revokes the whole family. Two concurrent refreshes give one 200 and one 401. Logout followed by refresh gives 401.
- Rejected writes leave storage unchanged; tests check the collection after the failure.
- Responses are parsed with the strict DTO schemas, so the documented shape and the real shape cannot drift, and no secret field can leak.

**Isolation (R07).** Jest `globalSetup` starts one in-memory MongoDB, and each worker uses its own database. Indexes are built before tests run. Collections are cleared between tests with `deleteMany`, which keeps the indexes. Factories create exactly the data each test needs, and any test file can run on its own. Test settings come from `tests/helpers/env.ts` (dummy secrets, low bcrypt cost, high rate limit), never from `.env`. Expired-token tests sign a token that has already expired instead of sleeping. The 429 test builds an app with a limit of 2.

**TDD loop for each slice:**
1. Write a failing test.
2. Write the code until it passes.
3. Tidy up while the tests stay green.

The commit history shows the order: a `test(...)` commit, then a `feat(...)` commit.

**Scripts:** `dev`, `build`, `start`, `typecheck`, `lint`, `test`, `test:unit`, `test:integration`, `test:api`, `test:coverage`, `seed:admin`. Jest runs with `testTimeout: 10000` and coverage thresholds of 85% lines and 80% branches.

## 11. Swagger

- The UI is at `/api-docs` and the raw document at `/api-docs.json` (OpenAPI 3.1).
- Each route file carries the `@openapi` block for its paths. A block has a tag, a summary, parameters, the request body with a realistic `example`, every success and error response, and `security: bearerAuth` on protected routes.
- `components.schemas` are generated from the Zod request and DTO schemas with `z.toJSONSchema`, so the documented shapes are the validated shapes.
- Tags appear in the order Auth, Users, Movies, Reviews.
- Tests check that the document lists exactly the methods, paths, statuses and security in section 5, that every `$ref` resolves, that every request example passes its own schema, and that the UI page returns 200.

## 12. Rulebook compliance

| Rule | Status | How | Evidence |
|---|---|---|---|
| R01 Workflow first | Applied | Section 1 | This document's brief, with a success and a failure example |
| R02 Stable interfaces | Applied | Section 5, layered modules, one error shape | Swagger document, `requests.http`, API tests that parse strict DTO schemas |
| R03 Runtime validation | Applied | Section 8 | Tests for invalid input, unknown fields and oversized bodies |
| R04 Durable invariants | Applied | Section 9 | Duplicate and concurrent-write tests |
| R05 Authorization at the resource | Applied | Section 7 | Authorized, anonymous and wrong-user tests for every write route |
| R06 Credentials and sessions | Applied | Section 6 | Expiry, reuse, logout and concurrent-refresh tests |
| R07 Independent startup and tests | Applied | `app.ts` separate from `server.ts`; disposable database | Any test file runs on its own with test config |
| R08 Contract before refactor | Applied | Three test layers; test-first commit order | CI runs lint, typecheck, build and all tests |
| R09–R16 Model and evaluation | **Not applicable** | No model feature in this assignment | — |
| R17–R22 Retrieval and grounding | **Not applicable** | No retrieval feature | — |
| R23 Stage instrumentation | Not applicable (no provider or retrieval stages) | 500s are logged on the server, with no secrets | — |
| R24 Bounded release | Applied, light | Tagged release behind a CI gate | `docs/RELEASE.md`: version, owner, test and coverage results, rollback |

## 13. Build sequence

Each milestone ends green (lint, typecheck, build, tests) and is committed and pushed before the next one starts.

| # | Milestone | Exit evidence |
|---|---|---|
| M0 | **Scaffold and walking skeleton:** tooling, test harness, Docker Compose MongoDB, `createApp` with error handler, Swagger mount, CI | API tests for unknown route → 404, malformed JSON → 400 and oversized body → 413, all in the error shape |
| M1 | **Config and errors:** env parsing, `AppError`, error mapping, validation middleware | Unit tests for env, each error mapping and the validator |
| M2 | **Auth:** user model, register, login, `authenticate`, refresh rotation, reuse, logout, rate limit, `GET /users/me` | R06 test list and the mass-assignment test pass |
| M3 | **Movies:** model with unique index; create, read, search, filter, paginate, edit, delete; ownership | R05 matrix for movies; duplicate, concurrent-create and search tests |
| M4 | **Reviews and ratings:** model with compound index; nested create and list; get, edit, delete; `getRatingStats`; cascade on movie delete | Exact average and count from fixtures; concurrent duplicate-review test; R05 matrix for reviews |
| M5 | **Roles:** `requireRole`, `seed:admin`, `PATCH /users/:id/role` | Admin rows of the matrix pass; changing your own role is rejected |
| M6 | **Docs and release:** Swagger audit, coverage thresholds, README, `requests.http`, `docs/RELEASE.md` | The verification below passes; CI green; tag `v1.0.0` |

## 14. Verification

1. `npm run lint` is clean.
2. `npm run typecheck` and `npm run build` show no errors.
3. `npm run test:coverage` passes every unit, integration and API test and meets the thresholds. Then run one test file on its own to prove isolation.
4. `docker compose up -d`, then `npm run seed:admin`, then `npm run build`, then `npm start` (the built entry point).
5. In a browser at `http://localhost:3000/api-docs`, go through this flow:
   - register, log in and click Authorize
   - create a movie and post a review
   - `GET /movies/{id}` shows `reviewCount: 1` and the right `averageRating`
   - a second review by the same user returns 409
   - editing the review as another user returns 403
   - deleting the movie as an admin returns 204
6. CI is green on GitHub.

## 15. Not doing, and risks

**Not doing:** a frontend; AI features; deployment; CORS and Helmet (there is no browser client yet); email verification, password reset, account deletion and user listing; sorting movies by rating; stored rating counters; MongoDB transactions; a health endpoint; a generic base controller; demo seed data. The demo video is recorded separately, and the README has a checklist for it.

**Risks**
- `mongodb-memory-server` downloads a MongoDB binary on the first test run. This needs network access and takes about a minute.
- `Bearer` replaces the `JWT ` header prefix that some course slides show. Switching back is a one-line change if a grader's tests expect `JWT `.
