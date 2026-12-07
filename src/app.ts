import express, { type Express } from 'express';
import swaggerUi from 'swagger-ui-express';
import { buildOpenApiDocument } from './docs/swagger';
import { env } from './config/env';
import { AppError } from './errors/AppError';
import { errorHandler } from './middleware/errorHandler';
import { createAuthRateLimiter } from './middleware/rateLimit';
import { createAuthRouter } from './routes/auth.routes';
import { moviesRouter } from './routes/movies.routes';
import { reviewsRouter } from './routes/reviews.routes';
import { usersRouter } from './routes/users.routes';

export function createApp(options: { authRateLimitMax?: number } = {}): Express {
  const app = express();
  const authRateLimiter = createAuthRateLimiter(options.authRateLimitMax ?? env.AUTH_RATE_LIMIT_MAX);
  const openApiDocument = buildOpenApiDocument();

  app.use(express.json({ limit: '10kb' }));

  app.get('/api-docs.json', (_req, res) => {
    res.json(openApiDocument);
  });
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openApiDocument));

  app.use('/auth', createAuthRouter(authRateLimiter));
  app.use('/users', usersRouter);
  app.use('/movies', moviesRouter);
  app.use(reviewsRouter);

  app.use((req, _res, next) => {
    next(new AppError(404, 'NOT_FOUND', `Route ${req.method} ${req.path} not found`));
  });
  app.use(errorHandler);

  return app;
}
