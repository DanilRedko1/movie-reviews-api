import express, { type Express } from 'express';
import swaggerUi from 'swagger-ui-express';
import { buildOpenApiDocument } from './docs/swagger';
import { AppError } from './errors/AppError';
import { errorHandler } from './middleware/errorHandler';

export function createApp(): Express {
  const app = express();
  const openApiDocument = buildOpenApiDocument();

  app.use(express.json({ limit: '10kb' }));

  app.get('/api-docs.json', (_req, res) => {
    res.json(openApiDocument);
  });
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openApiDocument));

  app.use((req, _res, next) => {
    next(new AppError(404, 'NOT_FOUND', `Route ${req.method} ${req.path} not found`));
  });
  app.use(errorHandler);

  return app;
}
