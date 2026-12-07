import path from 'node:path';
import swaggerJsdoc from 'swagger-jsdoc';
import { z } from 'zod';

const errorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
  }),
});

export function buildOpenApiDocument(): Record<string, unknown> {
  const { $schema: _ignored, ...errorJsonSchema } = z.toJSONSchema(errorSchema);
  // Same extension as this file: .ts from source (tsx, ts-jest), .js when built.
  const routes = path.resolve(__dirname, '..', 'routes', `*${path.extname(__filename)}`);
  return swaggerJsdoc({
    definition: {
      openapi: '3.1.0',
      info: { title: 'Movie Reviews API', version: '1.0.0' },
      components: {
        securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
        schemas: { Error: errorJsonSchema },
      },
    },
    // Forward slashes only: backslashes break globbing on Windows.
    apis: [routes.replace(/\\/g, '/')],
  }) as Record<string, unknown>;
}
