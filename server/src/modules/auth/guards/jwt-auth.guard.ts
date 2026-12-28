import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  InternalServerErrorException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import jwt from 'jsonwebtoken';
import type { AuthenticatedUser } from '../interface/authenticated-user.interface.js';

interface RequestWithOptionalUser extends Request {
  user?: AuthenticatedUser;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<RequestWithOptionalUser>();

    // Get the Authorization header
    const authHeader = request.headers.authorization;

    // Check whether the header contains a Bearer token
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Authentication token is missing');
    }

    const token = authHeader.substring(7);

    // Get the JWT secret
    const secret =
      this.configService.get<string>('JWT_SECRET') || process.env.JWT_SECRET;

    if (!secret) {
      throw new InternalServerErrorException('JWT secret is not configured');
    }

    try {
      // Verify the token
      const decoded = jwt.verify(token, secret);

      // Make sure the decoded token contains the expected information
      if (
        typeof decoded === 'string' ||
        typeof decoded.sub !== 'string' ||
        typeof decoded.email !== 'string' ||
        (decoded.role !== 'customer' && decoded.role !== 'admin')
      ) {
        throw new UnauthorizedException('Invalid authentication token');
      }

      // Attach the authenticated user to the request
      request.user = {
        sub: decoded.sub,
        email: decoded.email,
        role: decoded.role,
      };

      return true;
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }

      if (error instanceof jwt.TokenExpiredError) {
        throw new UnauthorizedException(
          'Session has expired. Please sign in again.',
        );
      }

      if (error instanceof jwt.JsonWebTokenError) {
        throw new UnauthorizedException('Invalid authentication token');
      }

      if (error instanceof jwt.NotBeforeError) {
        throw new UnauthorizedException(
          'Authentication token is not active yet',
        );
      }

      throw error;
    }
  }
}
