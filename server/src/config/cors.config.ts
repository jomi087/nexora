import { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';

export const corsConfig: CorsOptions = {
  origin: process.env.ORIGIN, // Vite frontend
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
};
