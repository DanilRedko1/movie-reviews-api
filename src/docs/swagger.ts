import path from 'node:path';
import swaggerJsdoc from 'swagger-jsdoc';
import { z } from 'zod';
import { loginBody, loginResponseSchema, refreshBody, registerBody, tokenPairSchema } from '../schemas/auth.schema';
import { createMovieBody, movieDtoSchema, moviePageSchema, updateMovieBody } from '../schemas/movie.schema';
import { createReviewBody, reviewDtoSchema, reviewPageSchema, updateReviewBody } from '../schemas/review.schema';
import { updateRoleBody, userDtoSchema } from '../schemas/user.schema';

const errorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
  }),
});

// Add a schema here and `$ref: '#/components/schemas/<Name>'` works in any @openapi block.
// Default (output) mode: the only transforms are trim/lowercase, and input mode would drop
// the email format that the pipe carries.
export const documentedSchemas: Record<string, z.ZodType> = {
  Error: errorSchema,
  User: userDtoSchema,
  UpdateRoleRequest: updateRoleBody,
  RegisterRequest: registerBody,
  LoginRequest: loginBody,
  RefreshRequest: refreshBody,
  TokenPair: tokenPairSchema,
  LoginResponse: loginResponseSchema,
  Movie: movieDtoSchema,
  CreateMovieRequest: createMovieBody,
  UpdateMovieRequest: updateMovieBody,
  MoviePage: moviePageSchema,
  Review: reviewDtoSchema,
  CreateReviewRequest: createReviewBody,
  UpdateReviewRequest: updateReviewBody,
  ReviewPage: reviewPageSchema,
};

export function buildOpenApiDocument(): Record<string, unknown> {
  const schemas = Object.fromEntries(
    Object.entries(documentedSchemas).map(([name, schema]) => {
      const jsonSchema: Record<string, unknown> = z.toJSONSchema(schema);
      delete jsonSchema.$schema; // OpenAPI 3.1 documents carry their own dialect
      return [name, jsonSchema];
    }),
  );
  // Same extension as this file: .ts from source (tsx, ts-jest), .js when built.
  const routes = path.resolve(__dirname, '..', 'routes', `*${path.extname(__filename)}`);
  return swaggerJsdoc({
    definition: {
      openapi: '3.1.0',
      info: { title: 'Movie Reviews API', version: '1.0.0' },
      // Declares the group order in Swagger UI.
      tags: [{ name: 'Auth' }, { name: 'Users' }, { name: 'Movies' }, { name: 'Reviews' }],
      components: {
        securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
        schemas,
      },
    },
    // Forward slashes only: backslashes break globbing on Windows.
    apis: [routes.replace(/\\/g, '/')],
  }) as Record<string, unknown>;
}
