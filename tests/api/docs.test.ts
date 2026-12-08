import request from 'supertest';
import { createApp } from '../../src/app';
import { documentedSchemas } from '../../src/docs/swagger';

type Auth = 'public' | 'refresh token in body' | 'user' | 'admin' | 'owner or admin';

// Transcribed from docs/SPEC.md section 5 (success code plus every code in the Errors column).
const ENDPOINTS: Array<{ method: string; path: string; auth: Auth; statuses: number[] }> = [
  { method: 'post', path: '/auth/register', auth: 'public', statuses: [201, 400, 409, 429] },
  { method: 'post', path: '/auth/login', auth: 'public', statuses: [200, 400, 401, 429] },
  { method: 'post', path: '/auth/refresh', auth: 'refresh token in body', statuses: [200, 400, 401, 429] },
  { method: 'post', path: '/auth/logout', auth: 'refresh token in body', statuses: [204, 400, 401] },
  { method: 'get', path: '/users/me', auth: 'user', statuses: [200, 401] },
  { method: 'patch', path: '/users/{id}/role', auth: 'admin', statuses: [200, 400, 401, 403, 404] },
  { method: 'get', path: '/movies', auth: 'public', statuses: [200, 400] },
  { method: 'post', path: '/movies', auth: 'user', statuses: [201, 400, 401, 409] },
  { method: 'get', path: '/movies/{id}', auth: 'public', statuses: [200, 400, 404] },
  { method: 'patch', path: '/movies/{id}', auth: 'owner or admin', statuses: [200, 400, 401, 403, 404, 409] },
  { method: 'delete', path: '/movies/{id}', auth: 'owner or admin', statuses: [204, 400, 401, 403, 404] },
  { method: 'get', path: '/movies/{movieId}/reviews', auth: 'public', statuses: [200, 400, 404] },
  { method: 'post', path: '/movies/{movieId}/reviews', auth: 'user', statuses: [201, 400, 401, 404, 409] },
  { method: 'get', path: '/reviews/{id}', auth: 'public', statuses: [200, 400, 404] },
  { method: 'patch', path: '/reviews/{id}', auth: 'owner or admin', statuses: [200, 400, 401, 403, 404] },
  { method: 'delete', path: '/reviews/{id}', auth: 'owner or admin', statuses: [204, 400, 401, 403, 404] },
];

const NO_SECURITY: Auth[] = ['public', 'refresh token in body'];
const HTTP_METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'];

/* eslint-disable @typescript-eslint/no-explicit-any */
type Doc = any;

const app = createApp();
let doc: Doc;

beforeAll(async () => {
  const res = await request(app).get('/api-docs.json');
  doc = res.body;
});

function collectRefs(node: unknown, found: string[] = []): string[] {
  if (Array.isArray(node)) node.forEach((n) => collectRefs(n, found));
  else if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      if (key === '$ref' && typeof value === 'string') found.push(value);
      else collectRefs(value, found);
    }
  }
  return found;
}

describe('API docs', () => {
  it('serves an OpenAPI 3.1 document with bearerAuth and the Error schema', async () => {
    const res = await request(app).get('/api-docs.json');
    expect(res.status).toBe(200);
    expect(res.body.openapi).toMatch(/^3\.1/);
    expect(res.body.components.securitySchemes.bearerAuth).toMatchObject({
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'JWT',
    });
    expect(res.body.components.schemas.Error).toBeDefined();
  });

  it('serves the Swagger UI page', async () => {
    const res = await request(app).get('/api-docs/');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/html/);
  });

  it('documents no path or method beyond the SPEC section 5 table', () => {
    const documented = Object.entries(doc.paths as Record<string, Doc>)
      .flatMap(([path, item]) =>
        Object.keys(item)
          .filter((k) => HTTP_METHODS.includes(k))
          .map((method) => `${method} ${path}`),
      )
      .sort();
    expect(documented).toEqual(ENDPOINTS.map((e) => `${e.method} ${e.path}`).sort());
  });

  describe.each(ENDPOINTS)('$method $path', ({ method, path, auth, statuses }) => {
    const op = (): Doc => doc.paths?.[path]?.[method];

    it('documents exactly the statuses in the spec table', () => {
      expect(Object.keys(op()?.responses ?? {}).sort()).toEqual(statuses.map(String).sort());
    });

    it(`has the right security for auth "${auth}"`, () => {
      const security = op()?.security;
      if (NO_SECURITY.includes(auth)) expect(security ?? []).toEqual([]);
      else expect(security).toEqual([{ bearerAuth: [] }]);
    });

    it('has a non-empty summary', () => {
      expect(typeof op()?.summary).toBe('string');
      expect(op().summary.trim()).not.toBe('');
    });

    it('declares every path parameter of the URL', () => {
      const inUrl = [...path.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
      const declared = ((op()?.parameters ?? []) as Doc[])
        .filter((p) => p.in === 'path')
        .map((p) => p.name)
        .sort();
      expect(declared).toEqual(inUrl);
    });

    it('references the Error schema in every 4xx and 5xx response', () => {
      for (const [status, response] of Object.entries<Doc>(op()?.responses ?? {})) {
        if (Number(status) < 400) continue;
        expect({
          status,
          ref: response.content?.['application/json']?.schema?.$ref,
        }).toEqual({ status, ref: '#/components/schemas/Error' });
      }
    });
  });

  it('lists the tag groups in the order Auth, Users, Movies, Reviews', () => {
    expect(doc.tags.map((t: { name: string }) => t.name)).toEqual(['Auth', 'Users', 'Movies', 'Reviews']);
  });

  it('gives every request body an example that its own schema accepts', () => {
    let checked = 0;
    for (const [path, item] of Object.entries<Doc>(doc.paths)) {
      for (const method of HTTP_METHODS) {
        const content = item[method]?.requestBody?.content?.['application/json'];
        if (!content) continue;
        const name = /^#\/components\/schemas\/(\w+)$/.exec(content.schema.$ref)?.[1] ?? '';
        const schema = documentedSchemas[name];
        expect({ op: `${method} ${path}`, hasExample: content.example !== undefined }).toEqual({
          op: `${method} ${path}`,
          hasExample: true,
        });
        expect({ op: `${method} ${path}`, valid: schema.safeParse(content.example).success }).toEqual({
          op: `${method} ${path}`,
          valid: true,
        });
        checked++;
      }
    }
    expect(checked).toBe(9);
  });

  it('resolves every $ref to an entry under components', () => {
    const refs = collectRefs(doc);
    expect(refs.length).toBeGreaterThan(0);
    for (const ref of refs) {
      const match = /^#\/components\/(\w+)\/(\w+)$/.exec(ref);
      expect({ ref, resolves: match !== null && doc.components?.[match[1]]?.[match[2]] !== undefined }).toEqual({
        ref,
        resolves: true,
      });
    }
  });
});
