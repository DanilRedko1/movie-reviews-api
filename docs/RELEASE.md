# Release record: v1.0.0

| Item | Value |
|---|---|
| Version | `v1.0.0` |
| Date | 2026-12-08 |
| Baseline | none (first release) |
| Owner | the submitting pair (repository maintainers) |
| Scope | Movie Reviews REST API: auth with refresh-token rotation, movies, reviews with computed ratings, roles, Swagger |

## Results

Final local run on 2026-12-08.

| Check | Result |
|---|---|
| `npm run lint` | passes, no warnings |
| `npm run typecheck` | passes |
| `npm run build` | passes |
| Real-server smoke | passed on 2026-12-08: MongoDB 8 in Docker, `npm run seed:admin` (run three times: created once, then unchanged), `npm start` from `dist`; Swagger UI in a browser (16 operations render, register, login, Authorize, a protected call) and a scripted HTTP flow of 53 checks (409s, 403s, rating 4 then 4.5, refresh reuse revocation, admin delete with cascade, 429 on the 11th auth call) |
| CI on GitHub (Ubuntu, Node 24) | passes on the first push: lint, typecheck, build, tests with coverage |
| `npm run test:coverage` | 26 suites, 411 tests, all passing |
| Unit (`tests/unit`) | 13 suites, 139 tests |
| Integration (`tests/integration`) | 5 suites, 60 tests |
| API (`tests/api`) | 8 suites, 212 tests |
| Coverage (all files) | lines 97.95%, branches 94.36%, statements 97.81%, functions 97.05% |
| Coverage gate | 85% lines and 80% branches in `jest.config.js`; met |

## Rulebook evidence

| Rule | How it is met | Evidence |
|---|---|---|
| R01 Workflow first | Feature brief with user, input, output, permitted data, success and failure example, measures and budgets | `docs/SPEC.md` section 1; success path in `tests/api/reviews.test.ts` ("a signed-in user reviews a movie, which then shows count 1 and average 4; a second review is a 409") |
| R02 Stable interfaces | One endpoint table, layered modules, one error shape, strict DTO schemas, Swagger kept equal to the table by a test | `docs/SPEC.md` section 5; `tests/api/docs.test.ts` (statuses, security, `$ref`s and paths checked against the table); `src/docs/swagger.ts`; `requests.http` |
| R03 Runtime validation | Zod env, body, params and query schemas, strict objects, 10 kB body limit | `tests/api/auth.test.ts` ("rejects role: \"admin\" with 400 and stores nothing"); `tests/api/movies.test.ts` ("rejects createdBy in the body with 400 and stores nothing"); `tests/api/skeleton.test.ts` (malformed JSON 400, oversized body 413); `tests/unit/env.test.ts`; `tests/unit/movie.schema.test.ts`; `docs/SPEC.md` section 8 |
| R04 Durable invariants | Unique indexes decide, duplicate-key errors become 409; ratings are aggregated on read | `tests/api/reviews.test.ts` ("two parallel posts by one user give exactly one 201, one 409 and one stored review"); `tests/api/movies.test.ts` ("two parallel creates of the same movie give one 201, one 409 and one stored movie"); `tests/api/auth.test.ts` ("lets exactly one of two parallel registrations with one email win"); `tests/integration/reviews.service.test.ts` (exact average 4.33); `tests/integration/movies.service.test.ts`; `docs/SPEC.md` section 9 |
| R05 Authorization at the resource | Identity from the verified token, role read from the database, one pure `canModify` rule; 401, 403 and admin cases tested per write route | `tests/api/movies.test.ts` and `tests/api/reviews.test.ts` (anonymous 401, other user 403, admin allowed); `tests/api/users.role.test.ts`; `tests/api/users.me.test.ts` ("reads the role from the database, not from the token"); `tests/unit/policy.test.ts`; `tests/unit/requireRole.test.ts`; `docs/SPEC.md` section 7 |
| R06 Credentials and sessions | bcrypt passwords, pinned HS256 tokens, rotating hashed refresh tokens, reuse revocation, logout, auth rate limit | `tests/api/users.me.test.ts` ("answers an expired access token with TOKEN_EXPIRED"); `tests/api/auth.test.ts` ("revokes the whole family when an old token is reused", "lets exactly one of two concurrent refreshes succeed", "returns 204 and the token can no longer refresh"); `tests/integration/auth.service.test.ts` (digests stored, never raw tokens); `tests/unit/token.service.test.ts`; `tests/api/auth.ratelimit.test.ts`; `docs/SPEC.md` section 6 |
| R07 Independent startup and tests | `createApp()` neither listens nor connects; in-memory database, per-worker databases, test config never read from `.env` | `src/app.ts`; `src/server.ts`; `tests/helpers/globalSetup.ts`; `tests/helpers/env.ts`; `tests/helpers/db.ts`; `tests/integration/db.test.ts`; any test file runs alone (for example `npx jest tests/api/docs.test.ts`) |
| R08 Contract before refactor | Three test layers written test-first (the commit history shows `test(...)` before `feat(...)`); CI runs every check on each push | `.github/workflows/ci.yml` (lint, typecheck, build, `test:coverage`); `tests/unit`, `tests/integration`, `tests/api`; `jest.config.js` (coverage gate); `docs/SPEC.md` section 10 |
| R09–R16 Model and evaluation | Not applicable: Assignment 1 has no model feature | `docs/SPEC.md` sections 12 and 15 |
| R17–R22 Retrieval and grounding | Not applicable: no retrieval feature | `docs/SPEC.md` sections 12 and 15 |
| R23 Stage instrumentation | Not applicable: no provider or retrieval stages (500s are logged server-side only, with no secrets) | `docs/SPEC.md` section 12 |
| R24 Bounded release | Versioned release with an owner, results, known limits and a rollback rule; CI gates `main` | this file; `.github/workflows/ci.yml`; `package.json` version `1.0.0`; tag `v1.0.0` |

## Known limitations

- Logout revokes the refresh token only. An access token already issued stays valid until it expires (15 minutes by default). (SPEC section 6)
- MongoDB transactions are not used (they need a replica set). A review created in the same instant its movie is deleted could be left orphaned; it is unreachable through the movie routes. (SPEC section 9)
- Reuse of a refresh token revokes all of that user's refresh tokens, including when two requests race with the same token; the loser is signed out everywhere. This is the documented policy. (SPEC section 6)
- A user keeps at most 5 refresh tokens. A sixth sign-in drops the oldest one; when that device next refreshes, its token counts as reuse and all of the user's sessions are revoked. Sending the same logout request twice has the same effect. This follows the reuse policy. (SPEC section 6)
- Not built: frontend, AI features, deployment, CORS and Helmet, email verification, password reset, account deletion, user listing, sorting movies by rating, stored rating counters, a health endpoint, demo seed data. (SPEC section 15)
- The `Authorization` scheme is `Bearer`, not the `JWT ` prefix some course slides show; switching is a one-line change. (SPEC section 15)
- The first test run downloads a MongoDB binary and needs network (about a minute). (SPEC section 15)
- Behind a reverse proxy, Express `trust proxy` must be configured; the app does not set it, so the auth rate limiter would see one client.
- `npm audit --omit=dev` reports 3 moderate advisories in `glob` and `minimatch`, pulled in by `swagger-jsdoc`. The glob pattern in `src/docs/swagger.ts` is a constant built from the file path, never request input. The only offered fix (`npm audit fix --force`) installs the older `swagger-jsdoc@6.2.8`, so it was not applied.

## Rollback

- Trigger: CI fails on `main`, or a defect is confirmed in an authorization rule or a session rule (tokens, refresh, logout, roles).
- Procedure: revert to the previous tag (`git revert` the offending commits, or deploy the previous tag). Before the next change, turn the defect into a failing test, then fix it. For `v1.0.0` there is no earlier release, so the rollback is to stop serving the build until the failing test is fixed.

## Release checklist

- [x] Local verification done (lint, typecheck, build, tests with coverage, `tests/api/docs.test.ts` alone, real-server smoke)
- [x] CI green on GitHub (first push, 2026-12-08)
- [ ] Demo video recorded (steps in the README)
- [x] Tag `v1.0.0` created (on the release commit, after CI passed on it)
