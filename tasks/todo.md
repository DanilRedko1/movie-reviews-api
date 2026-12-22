# Milestones

Each milestone ends green (lint, typecheck, build, tests) and is committed and pushed before the next one starts.

## M0: scaffold and walking skeleton
- [x] Tooling: package, TypeScript, ESLint, `.gitignore`, Docker Compose MongoDB
- [x] Test harness: one in-memory MongoDB per run, a database per worker, helpers
- [x] CI workflow (lint, typecheck, build, tests with coverage)
- [x] `createApp` with the JSON size limit, Swagger UI, 404 handler and error handler
- [x] API tests: unknown route 404, malformed JSON 400, oversized body 413

## M1: config and errors
- [x] `parseEnv` with Zod, failing with a readable list of problems
- [x] `AppError` with status, code, message and details
- [x] Central error handler for Zod, body-parser, framework 4xx, MongoDB duplicate key, Mongoose and unknown errors
- [x] `validate` middleware writing parsed input to `res.locals.input`

## M2: auth
- [x] User model with a unique email index
- [x] Register, login, `authenticate` middleware
- [x] Refresh rotation, reuse detection, logout
- [x] Rate limit on register, login and refresh
- [x] `GET /users/me`; mass-assignment test

## M3: movies
- [ ] Movie model with a unique (title, year) index that ignores letter case
- [ ] Create, read, edit and delete, with an ownership check (`canModify`)
- [ ] Search, filter, sort and pagination on `GET /movies`
- [ ] Duplicate and concurrent-create tests

## M4: reviews and ratings
- [ ] Review model with a unique (movie, author) index
- [ ] Nested create and list; get, edit, delete
- [ ] `getRatingStats` in the movie list and detail
- [ ] Cascade delete of reviews with their movie
- [ ] Concurrent duplicate-review test

## M5: roles
- [ ] `requireRole` middleware
- [ ] `PATCH /users/:id/role`; changing your own role is rejected
- [ ] Admin override on movies and reviews
- [ ] `seed:admin` script

## M6: docs and release
- [ ] Swagger audit: every route, status, security setting, `$ref` and request example checked against the spec table
- [ ] Coverage thresholds on
- [ ] README: setup, run, test, Swagger, demo-video checklist
- [ ] `requests.http`
- [ ] Real-server check and `docs/RELEASE.md`
- [ ] Tag `v1.0.0` after green CI
