# Movie Reviews API

REST API for a shared catalogue of movies and their reviews. Node 24, Express 5, TypeScript, MongoDB (Mongoose), Zod, Swagger. The full specification is in [docs/SPEC.md](docs/SPEC.md).

## Prerequisites

- Node 24
- Docker, for a local MongoDB

## Setup

```
npm install
cp .env.example .env
docker compose up -d
npm run dev
```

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

## API docs

Swagger UI: http://localhost:3000/api-docs. Raw OpenAPI document: http://localhost:3000/api-docs.json.
