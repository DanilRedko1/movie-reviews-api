import request from 'supertest';
import { createApp } from '../../src/app';

const app = createApp();

describe('API docs', () => {
  it('serves the OpenAPI document', async () => {
    const res = await request(app).get('/api-docs.json');
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe('3.1.0');
    expect(res.body.components.securitySchemes.bearerAuth).toMatchObject({ type: 'http', scheme: 'bearer' });
    expect(res.body.components.schemas.Error).toBeDefined();
  });

  it('serves Swagger UI as HTML', async () => {
    const res = await request(app).get('/api-docs/');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/html/);
  });
});

type Auth = 'public' | 'refresh token in body' | 'user' | 'admin' | 'owner or admin';

// SPEC section 5, as OpenAPI paths.
const ENDPOINTS: { method: string; path: string; auth: Auth; statuses: number[] }[] = [
  { method: 'post', path: '/auth/register', auth: 'public', statuses: [201, 400, 409, 429] },
  { method: 'post', path: '/auth/login', auth: 'public', statuses: [200, 400, 401, 429] },
  { method: 'post', path: '/auth/refresh', auth: 'refresh token in body', statuses: [200, 400, 401, 429] },
  { method: 'post', path: '/auth/logout', auth: 'refresh token in body', statuses: [204, 400, 401] },
  { method: 'get', path: '/users/me', auth: 'user', statuses: [200, 401] },
  { method: 'post', path: '/movies', auth: 'user', statuses: [201, 400, 401, 409] },
  { method: 'get', path: '/movies', auth: 'public', statuses: [200, 400] },
  { method: 'get', path: '/movies/{id}', auth: 'public', statuses: [200, 400, 404] },
  { method: 'patch', path: '/movies/{id}', auth: 'owner or admin', statuses: [200, 400, 401, 403, 404, 409] },
  { method: 'delete', path: '/movies/{id}', auth: 'owner or admin', statuses: [204, 400, 401, 403, 404] },
  { method: 'post', path: '/movies/{movieId}/reviews', auth: 'user', statuses: [201, 400, 401, 404, 409] },
  { method: 'get', path: '/movies/{movieId}/reviews', auth: 'public', statuses: [200, 400, 404] },
  { method: 'get', path: '/reviews/{id}', auth: 'public', statuses: [200, 400, 404] },
  { method: 'patch', path: '/reviews/{id}', auth: 'owner or admin', statuses: [200, 400, 401, 403, 404] },
  { method: 'delete', path: '/reviews/{id}', auth: 'owner or admin', statuses: [204, 400, 401, 403, 404] },
];

interface Operation {
  summary?: string;
  security?: unknown;
  parameters?: { name: string; in: string }[];
  responses: Record<string, { content?: Record<string, { schema?: { $ref?: string } }> }>;
}

describe.each(ENDPOINTS)('$method $path', ({ method, path, auth, statuses }) => {
  let operation: Operation;
  beforeAll(async () => {
    const res = await request(app).get('/api-docs.json');
    operation = res.body.paths?.[path]?.[method];
    expect(operation).toBeDefined();
  });

  it('documents exactly the expected statuses', () => {
    expect(Object.keys(operation.responses).map(Number).sort()).toEqual([...statuses].sort());
  });

  it('declares bearer security only for signed-in routes', () => {
    const signedIn = ['user', 'admin', 'owner or admin'].includes(auth);
    expect(operation.security).toEqual(signedIn ? [{ bearerAuth: [] }] : undefined);
  });

  it('has a summary', () => {
    expect(operation.summary?.trim()).toBeTruthy();
  });

  it('declares every path parameter', () => {
    const declared = (operation.parameters ?? []).filter((p) => p.in === 'path').map((p) => p.name);
    expect(declared.sort()).toEqual([...path.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort());
  });

  it('uses the Error schema for every failure', () => {
    for (const status of statuses.filter((s) => s >= 400)) {
      expect(operation.responses[status].content?.['application/json'].schema?.$ref).toBe(
        '#/components/schemas/Error',
      );
    }
  });
});
