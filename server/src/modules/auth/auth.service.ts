import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  BadRequestException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { SignupDto } from './dto/signup.dto.js';
import { SigninDto } from './dto/signin.dto.js';
import type { AuthenticatedUser } from './interface/authenticated-user.interface.js';
import { Repository } from 'typeorm';
import {
  User,
  UserRole,
} from '../../infrastructure/database/entities/user.entity.js';
import { InjectRepository } from '@nestjs/typeorm';

export interface AuthResponse {
  email: string;
  token: string;
}

export interface AuthenticatedUserResponse {
  email: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly SALT_ROUNDS = 10;

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Registers a new user.
   * - Validates unique email
   * - Hashes the password using bcryptjs
   * - Creates the user
   * - Returns the user email and a signed JWT
   */
  async signup(signupDto: SignupDto): Promise<AuthResponse> {
    if (!signupDto.email || !signupDto.password) {
      throw new BadRequestException('Email and password are required');
    }

    const normalizedEmail = signupDto.email.trim().toLowerCase();

    const existingUser = await this.userRepository.findOne({
      where: { email: normalizedEmail },
    });

    if (existingUser) {
      throw new ConflictException('User with this email already exists');
    }

    const hashedPassword = await bcrypt.hash(
      signupDto.password,
      this.SALT_ROUNDS,
    );

    const savedUser = await this.userRepository.save({
      email: normalizedEmail,
      password: hashedPassword,
    });

    const { id, email, role } = savedUser;

    const token = this.generateToken(id, email, role);

    return {
      email,
      token,
    };
  }

  /**
   * Authenticates an existing user.
   * - Finds user by email
   * - Verifies password using bcryptjs
   * - Returns the user email and a signed JWT
   */
  async signin(signinDto: SigninDto): Promise<AuthResponse> {
    if (!signinDto.email || !signinDto.password) {
      throw new BadRequestException('Email and password are required');
    }

    const normalizedEmail = signinDto.email.trim().toLowerCase();

    const user = await this.userRepository.findOne({
      where: { email: normalizedEmail },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const isPasswordValid = await bcrypt.compare(
      signinDto.password,
      user.password,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const token = this.generateToken(user.id, user.email, user.role);

    return {
      email: user.email,
      token,
    };
  }

  /**
   * Retrieves the currently authenticated user's email.
   * Expects the user object attached to req.user by authentication middleware.
   */
  async getCurrentUser(
    user: AuthenticatedUser,
  ): Promise<AuthenticatedUserResponse> {
    if (!user) {
      throw new UnauthorizedException('User is not authenticated');
    }

    if (typeof user === 'object' && user.email) {
      return {
        email: user.email,
      };
    }

    const userId = user.sub; //sub === id
    if (userId) {
      const dbUser = await this.userRepository.findOne({
        where: { id: userId },
        select: { email: true },
      });

      if (dbUser) {
        return {
          email: dbUser.email,
        };
      }
    }

    throw new UnauthorizedException(
      'Authenticated user email could not be resolved',
    );
  }

  /**
   * Helper to sign a JWT token.
   * Reads JWT secret from environment/config and refuses to sign if missing.
   */
  private generateToken(userId: string, email: string, role: UserRole): string {
    const secret =
      this.configService.get<string>('JWT_SECRET') || process.env.JWT_SECRET;

    if (!secret) {
      this.logger.error('JWT_SECRET environment variable is not configured');
      throw new InternalServerErrorException(
        'Authentication configuration error: JWT secret is missing',
      );
    }

    return jwt.sign({ sub: userId, email, role }, secret, {
      expiresIn: '24h',
    } as jwt.SignOptions);
  }
}
