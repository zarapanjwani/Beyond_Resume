import pino from 'pino';
import { env, isProd, isServerless } from './env.js';

/**
 * Central logger. Sensitive fields are redacted so passwords, tokens,
 * cookies, recovery codes and resume text never reach the logs.
 */
export const logger = pino({
  level: env.NODE_ENV === 'test' ? 'silent' : isProd ? 'info' : 'debug',
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'res.headers["set-cookie"]',
      '*.password',
      '*.currentPassword',
      '*.newPassword',
      '*.confirmPassword',
      '*.token',
      '*.refreshToken',
      '*.accessToken',
      '*.code',
      '*.recoveryCode',
      '*.resumeText',
      '*.jdText',
    ],
    censor: '[REDACTED]',
  },
  // pino-pretty is a dev-only package: it is not installed on Vercel or in production images.
  transport: isProd || isServerless ? undefined : { target: 'pino-pretty', options: { colorize: true, translateTime: 'SYS:HH:MM:ss' } },
});
