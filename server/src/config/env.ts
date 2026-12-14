import 'dotenv/config';
import { z } from 'zod';

/**
 * All environment variables are validated once at startup.
 * If anything required is missing or malformed the server refuses to boot (fail fast).
 */
/** A transaction pooler hands each query to any free connection, so session settings and locks do not stick. */
export function isTransactionPooler(url: string): boolean {
  try {
    const u = new URL(url);
    // Supabase transaction pooler: port 6543. Neon pooled address: "-pooler" in the host name.
    return u.port === '6543' || /-pooler\./i.test(u.hostname) || /pgbouncer=true/i.test(u.search);
  } catch {
    return false;
  }
}

const schema = z.object({
  // On Vercel an unset NODE_ENV means production (Vercel does not set it for functions).
  NODE_ENV: z.enum(['development', 'test', 'production']).default(process.env.VERCEL ? 'production' : 'development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CLIENT_ORIGIN: z.string().url(),
  // Forgives the usual copy slips: a "psql '...'" snippet, quotes, or "DATABASE_URL=" pasted into the value.
  DATABASE_URL: z.string().min(1)
    .transform((v) => v.trim().replace(/^DATABASE_URL\s*=\s*/i, '').replace(/^psql\s+/i, '').replace(/^(['"])(.*)\1$/, '$2').trim())
    .refine((v) => /^postgres(ql)?:\/\/[^\s]+$/i.test(v), 'must look like postgresql://user:password@host/dbname?sslmode=require')
    .refine((v) => !process.env.VERCEL || !/@(localhost|127\.0\.0\.1)(:|\/)/i.test(v), 'points to localhost; on Vercel use your Neon connection string'),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  ACCESS_TOKEN_TTL_MIN: z.coerce.number().int().positive().default(15),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(7),
  /** Each key setting may hold one key, or several separated by commas. Backup keys are used when the first one fails. */
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_API_KEY_2: z.string().optional().default(''),
  GEMINI_MODEL: z.string().optional().default(''),
  GROQ_API_KEY: z.string().optional().default(''),
  GROQ_API_KEY_2: z.string().optional().default(''),
  /** One model name, or several separated by commas (tried in order). */
  GROQ_MODEL: z.string().optional().default(''),
  AI_TIMEOUT_MS: z.coerce.number().int().positive().default(30000),
  AI_MAX_CONCURRENCY: z.coerce.number().int().positive().default(3),
  // Vercel refuses request bodies over 4.5 MB, so 4 MB is the most a resume upload can be there.
  MAX_PDF_MB: z.coerce.number().positive().default(4).transform((v) => (process.env.VERCEL ? Math.min(v, 4) : v)),
  /** Folder with the built website. If it exists the API server also serves the website (one service to deploy). */
  CLIENT_DIST: z.string().default('../client/dist'),
  /**
   * How many proxies sit in front of the server in production, so req.ip is the visitor's real IP
   * (rate limits and lockouts are per IP). 1 = the host's own proxy (Render, Docker host).
   * 2 = Vercel in front of Render (the website forwards /api to the server).
   */
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(1),
  /** Set to true in containers where Chrome cannot create its own sandbox. */
  CHROME_NO_SANDBOX: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  /**
   * Optional second address for the few jobs that hold a database lock for a while (setting up tables on
   * start, the job collection run). Needed when DATABASE_URL is a transaction pooler (Supabase port 6543),
   * which serves many users at once but cannot hold such locks. Use the session pooler (port 5432) here.
   */
  DATABASE_SESSION_URL: z.string().trim().optional().default('')
    .transform((v) => v.replace(/^DATABASE_SESSION_URL\s*=\s*/i, '').replace(/^psql\s+/i, '').replace(/^(['"])(.*)\1$/, '$2').trim())
    .refine((v) => v === '' || /^postgres(ql)?:\/\/[^\s]+$/i.test(v), 'must look like postgresql://user:password@host:5432/dbname'),
  // Vercel runs many copies at once that share the database's connection limit, so each one keeps few.
  DB_POOL_MAX: z.coerce.number().int().min(1).max(50).default(process.env.VERCEL ? 3 : 10),
  DB_STATEMENT_TIMEOUT_MS: z.coerce.number().int().positive().default(30000),
  /** Admin area. Switched off (404) unless ALL four admin values are set. Kept in env, never in the database. */
  ADMIN_EMAIL: z.string().trim().toLowerCase().optional().default(''),
  ADMIN_PASSWORD_HASH: z.string().optional().default('').transform((v) => v.trim().replace(/^(['"])(.*)\1$/, '$2')),
  /** No longer used (admin sign-in is email + password). Still accepted so an old .env keeps working. */
  ADMIN_TOTP_SECRET: z.string().trim().optional().default(''),
  ADMIN_JWT_SECRET: z.string().optional().default(''),
  /** Optional comma separated list of IPs allowed to open the admin area. */
  ADMIN_IP_ALLOWLIST: z.string().optional().default(''),
  /** false = nobody can create a new user account (existing accounts still log in). On by default. */
  ALLOW_REGISTRATION: z.enum(['true', 'false']).optional().default('true').transform((v) => v === 'true'),
  /**
   * Serverless hosts (Vercel): the job refresh is started by calling GET /api/v1/cron/discovery with
   * "Authorization: Bearer <CRON_SECRET>". Vercel Cron sends this header by itself. Empty = endpoint off.
   */
  CRON_SECRET: z.string().trim().optional().default(''),
  /** Job discovery: collect jobs on a schedule (on by default, off in tests). Times are HH:MM in DISCOVERY_TIMEZONE. */
  DISCOVERY_ENABLED: z.enum(['true', 'false']).optional().transform((v) => (v === undefined ? process.env['NODE_ENV'] !== 'test' : v === 'true')),
  DISCOVERY_TIMES: z.string().default('08:00,20:00'),
  DISCOVERY_TIMEZONE: z.string().default('Asia/Kolkata').refine((tz) => { try { new Intl.DateTimeFormat('en-GB', { timeZone: tz }); return true; } catch { return false; } }, 'must be a time zone such as Asia/Kolkata'),
  /** Your contact links, shown to users in the small "Contact" box. Either may be left empty. */
  CONTACT_LINKEDIN_URL: z.string().url().refine((u) => /^https:\/\/([a-z]+\.)?linkedin\.com\//i.test(u), 'must be a https://www.linkedin.com/... link').optional().or(z.literal('')).default(''),
  CONTACT_EMAIL: z.string().trim().email().optional().or(z.literal('')).default(''),
}).superRefine((v, ctx) => {
  const adminSet = [v.ADMIN_EMAIL, v.ADMIN_PASSWORD_HASH, v.ADMIN_JWT_SECRET].filter(Boolean).length;
  if (adminSet > 0 && adminSet < 3) ctx.addIssue({ code: 'custom', path: ['ADMIN_EMAIL'], message: 'set all of ADMIN_EMAIL, ADMIN_PASSWORD_HASH, ADMIN_JWT_SECRET, or none' });
  // Three values make up the admin config (the old TOTP secret was removed). This used to say 4, so these checks never ran.
  if (adminSet === 3) {
    if (!/^\$2[aby]\$\d{2}\$.{53}$/.test(v.ADMIN_PASSWORD_HASH)) ctx.addIssue({ code: 'custom', path: ['ADMIN_PASSWORD_HASH'], message: 'must be a bcrypt hash (run npm run admin:setup)' });
    if (v.ADMIN_JWT_SECRET.length < 32) ctx.addIssue({ code: 'custom', path: ['ADMIN_JWT_SECRET'], message: 'must be at least 32 characters' });
    if ([v.JWT_ACCESS_SECRET, v.JWT_REFRESH_SECRET].includes(v.ADMIN_JWT_SECRET)) ctx.addIssue({ code: 'custom', path: ['ADMIN_JWT_SECRET'], message: 'must differ from the user token secrets' });
  }
  if (v.JWT_ACCESS_SECRET === v.JWT_REFRESH_SECRET) {
    ctx.addIssue({ code: 'custom', path: ['JWT_REFRESH_SECRET'], message: 'must be different from JWT_ACCESS_SECRET' });
  }
  if (isTransactionPooler(v.DATABASE_URL) && !v.DATABASE_SESSION_URL) {
    ctx.addIssue({ code: 'custom', path: ['DATABASE_SESSION_URL'], message: 'DATABASE_URL is a pooled address (Supabase port 6543 or Neon -pooler), so also set DATABASE_SESSION_URL: Supabase session pooler (port 5432) or Neon direct address (no -pooler)' });
  }
  if (v.DATABASE_SESSION_URL && isTransactionPooler(v.DATABASE_SESSION_URL)) {
    ctx.addIssue({ code: 'custom', path: ['DATABASE_SESSION_URL'], message: 'must not be a pooled address: use the Supabase session pooler (port 5432) or the Neon direct address (no -pooler)' });
  }
  if (v.CRON_SECRET && v.CRON_SECRET.length < 24) ctx.addIssue({ code: 'custom', path: ['CRON_SECRET'], message: 'must be at least 24 characters (make one with the same command as the JWT secrets)' });
  if (v.NODE_ENV === 'production') {
    if (!v.CLIENT_ORIGIN.startsWith('https://')) ctx.addIssue({ code: 'custom', path: ['CLIENT_ORIGIN'], message: 'must start with https:// in production' });
    if (/change_me|changeme|secret_here/i.test(v.JWT_ACCESS_SECRET + v.JWT_REFRESH_SECRET)) {
      ctx.addIssue({ code: 'custom', path: ['JWT_ACCESS_SECRET'], message: 'looks like a placeholder, use a random value' });
    }
  }
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  const problems = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
  // Logger is not available yet (it depends on env), so use stderr directly.
  console.error(`\nInvalid or missing environment variables:\n${problems}\n`);
  process.exit(1);
}

export const env = parsed.data;
export const isProd = env.NODE_ENV === 'production';
/** True on Vercel: no long-running process, so no in-process scheduler; work after a reply must use keepAlive(). */
export const isServerless = Boolean(process.env.VERCEL);
export const adminEnabled = Boolean(env.ADMIN_EMAIL && env.ADMIN_PASSWORD_HASH && env.ADMIN_JWT_SECRET);
