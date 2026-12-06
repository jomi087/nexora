export interface AuthenticatedUser {
  sub: string;
  email: string;
  role: 'customer' | 'admin';
}
