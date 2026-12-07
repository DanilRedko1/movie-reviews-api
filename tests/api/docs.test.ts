import request from 'supertest';
import { createApp } from '../../src/app';

// Later milestones append [method, path] entries as they add routes.
const EXPECTED_PATHS: Array<[string, string]> = [
  ['post', '/auth/register'],
  ['post', '/auth/login'],
  ['post', '/auth/refresh'],
  ['post', '/auth/logout'],
  ['get', '/users/me'],
  ['patch', '/users/{id}/role'],
  ['get', '/movies'],
  ['post', '/movies'],
  ['get', '/movies/{id}'],
  ['patch', '/movies/{id}'],
  ['delete', '/movies/{id}'],
  ['get', '/movies/{movieId}/reviews'],
  ['post', '/movies/{movieId}/reviews'],
  ['get', '/reviews/{id}'],
  ['patch', '/reviews/{id}'],
  ['delete', '/reviews/{id}'],
];

const app = createApp();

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

  it('documents every expected method and path', async () => {
    const res = await request(app).get('/api-docs.json');
    for (const [method, path] of EXPECTED_PATHS) {
      expect({ method, path, documented: res.body.paths?.[path]?.[method] !== undefined }).toEqual({
        method,
        path,
        documented: true,
      });
    }
  });
});
