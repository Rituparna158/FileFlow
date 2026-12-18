import type { RequestHandler } from 'express';
import { ForbiddenError } from '../errors.js';

/** On AWS, CloudFront adds this header, so nobody can call the API around CloudFront. */
export function requireOriginSecret(secret: string): RequestHandler {
  return (req, _res, next) => {
    if (req.get('x-origin-secret') !== secret) throw new ForbiddenError('Forbidden');
    next();
  };
}
