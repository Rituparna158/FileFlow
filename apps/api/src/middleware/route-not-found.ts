import type { RequestHandler } from 'express';
import { NotFoundError } from '../errors.js';

export const routeNotFound: RequestHandler = () => {
  throw new NotFoundError('Route not found');
};
