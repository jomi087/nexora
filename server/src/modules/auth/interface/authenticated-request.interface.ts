import type { Request } from 'express';
import { AuthenticatedUser } from './authenticated-user.interface.js';

export interface AuthenticatedRequest extends Request {
  user: AuthenticatedUser;
}
