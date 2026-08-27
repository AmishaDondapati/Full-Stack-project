import jwt, { SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';
import { AuthUser } from '../types';

export function generateAccessToken(user: AuthUser): string {
  const options: SignOptions = { expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'] };
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      tenantId: user.tenantId,
      candidateId: user.candidateId,
    },
    env.JWT_SECRET as string,
    options
  );
}

export function generateRefreshToken(userId: string): string {
  const options: SignOptions = { expiresIn: env.REFRESH_TOKEN_EXPIRES_IN as SignOptions['expiresIn'] };
  return jwt.sign({ sub: userId }, env.REFRESH_TOKEN_SECRET as string, options);
}

export function verifyRefreshToken(token: string): { sub: string } {
  return jwt.verify(token, env.REFRESH_TOKEN_SECRET as string) as { sub: string };
}
