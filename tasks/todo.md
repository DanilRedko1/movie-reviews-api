# Milestones

Each milestone ends green (lint, typecheck, build, tests) and is committed before the next starts.

## M0 — Scaffold and walking skeleton
- [x] Package and tool config, `.gitignore`, `.env.example`, Docker Compose MongoDB
- [x] Test harness: one in-memory MongoDB per run, per-worker databases, helpers
- [x] `createApp` with JSON parser limit, Swagger UI, 404 handler and error handler
- [x] `docs/SPEC.md`, `tasks/todo.md`, README
- [x] CI workflow (lint, typecheck, build, coverage)
- [x] API tests: unknown route 404, malformed JSON 400, oversized body 413

## M1 — Config and errors
- [x] `parseEnv` with Zod, fails with a readable list of problems
- [x] `AppError` with status, code, message, details
- [x] Central error handler mapping Zod, body-parser, Mongo duplicate key, Mongoose errors, unknown errors
- [x] `validate` middleware writing parsed input to `res.locals.input`

## M2 — Auth
- [x] User model with unique email index
- [x] Register, login, `authenticate` middleware
- [x] Refresh rotation, reuse detection, logout
- [x] Rate limit on `/auth/*`
- [x] `GET /users/me`; mass-assignment test

## M3 — Movies
- [x] Movie model with unique (title, year) collation index
- [x] Create, read, edit, delete with ownership check (`canModify`)
- [x] Search, filter, sort, pagination on `GET /movies`
- [x] Duplicate and concurrent-create tests

## M4 — Reviews and ratings
- [x] Review model with unique (movie, author) index
- [x] Nested create and list, get, edit, delete
- [x] `getRatingStats` in movie list and detail
- [x] Cascade delete of reviews with their movie
- [x] Concurrent duplicate review test

## M5 — Roles
- [x] `requireRole` middleware
- [x] `seed:admin` script
- [x] `PATCH /users/:id/role`, self-change rejected
- [x] Admin override on movies and reviews

## M6 — Docs and release
- [x] Swagger audit: every route documented, statuses, security and `$ref`s checked against the SPEC table
- [x] Coverage thresholds on
- [x] README: setup, run, test, Swagger, demo-video checklist
- [x] `requests.http`, `docs/RELEASE.md`
- [x] Final whole-repo review: 1 important finding (own-role check bypassed with an upper-case id) and 8 minor ones, fixed test-first
- [x] Real-server smoke: Docker MongoDB, `seed:admin`, built server, Swagger UI flow and scripted HTTP flow
- [ ] Tag `v1.0.0` (maintainers, after the first push and green CI)

## Review

What was built:
- M0: scaffold, test harness, `createApp`, CI workflow, 404/400/413 skeleton tests.
- M1: Zod env parsing, `AppError`, central error handler, `validate` middleware.
- M2: users, register, login, `authenticate`, refresh rotation with reuse revocation, logout, auth rate limit, `GET /users/me`.
- M3: movies with unique (title, year) index, ownership via `canModify`, search, filter, sort, pagination.
- M4: reviews with unique (movie, author) index, computed `reviewCount` and `averageRating`, cascade delete.
- M5: `requireRole`, `seed:admin`, `PATCH /users/:id/role`, admin override.
- M6: Swagger audit test against the SPEC table (no documentation defects found), coverage gate, README, `requests.http`, `docs/RELEASE.md`.
- Final review: ids are lower-cased at validation (closes the own-role bypass), an update racing a delete answers 404, the average rating rounds half up from the integer sum, Swagger has request examples and a fixed group order.

Final numbers: 26 suites, 411 tests (unit 139, integration 60, API 212), all passing. Coverage 97.95% lines, 94.36% branches (gate 85 / 80).

Remains for people: first push and CI check on GitHub, record the demo video (checklist in the README), create the `v1.0.0` tag, prepare the submission file.
