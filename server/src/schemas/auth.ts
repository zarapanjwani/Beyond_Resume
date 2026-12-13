import { z } from 'zod';
import { failedPasswordRules } from '../utils/passwordRules.js';

export const nameSchema = z
  .string()
  .transform((v) => v.trim().replace(/\s+/g, ' '))
  .pipe(
    z
      .string()
      .min(2, 'Name must be at least 2 characters.')
      .max(60, 'Name must be at most 60 characters.')
      .regex(/^\p{L}[\p{L} .'-]*$/u, 'Name can only contain letters, spaces, dots, hyphens and apostrophes.'),
  );

export const emailSchema = z
  .string()
  .transform((v) => v.trim().toLowerCase())
  .pipe(z.string().min(3, 'Enter a valid email address.').max(254, 'Email is too long.').email('Enter a valid email address.'));

/** Basic shape check only. Strength rules are applied where name/email context is known. */
const passwordInput = z.string().min(1, 'Password is required.').max(200, 'Password is too long.');

export function addPasswordRules(ctx: z.RefinementCtx, password: string, path: string, who: { name?: string; email?: string }) {
  const failed = failedPasswordRules(password, who);
  if (failed.length) {
    ctx.addIssue({ code: 'custom', path: [path], message: `Password needs: ${failed.join(', ').toLowerCase()}.` });
  }
}

export const registerSchema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    password: passwordInput,
    confirmPassword: z.string(),
    acceptTerms: z.literal(true, { message: 'You must accept the Terms and Privacy Policy.' }),
  })
  .superRefine((v, ctx) => {
    addPasswordRules(ctx, v.password, 'password', { name: v.name, email: v.email });
    if (v.password !== v.confirmPassword) ctx.addIssue({ code: 'custom', path: ['confirmPassword'], message: 'Passwords do not match.' });
  });

export const loginSchema = z.object({
  email: emailSchema,
  password: passwordInput,
});

const recoveryCodeInput = z
  .string()
  .trim()
  .min(1, 'Enter your recovery code.')
  .max(40, 'This recovery code is too long. Paste it exactly as it was shown.');

export const forgotVerifySchema = z.object({ email: emailSchema, code: recoveryCodeInput });

export const forgotResetSchema = z
  .object({
    email: emailSchema,
    code: recoveryCodeInput,
    newPassword: passwordInput,
    confirmPassword: z.string(),
  })
  .superRefine((v, ctx) => {
    addPasswordRules(ctx, v.newPassword, 'newPassword', { email: v.email });
    if (v.newPassword !== v.confirmPassword) ctx.addIssue({ code: 'custom', path: ['confirmPassword'], message: 'Passwords do not match.' });
  });

export const updateMeSchema = z
  .object({
    name: nameSchema.optional(),
    theme: z.enum(['light', 'dark', 'system']).optional(),
  })
  .refine((v) => v.name !== undefined || v.theme !== undefined, { message: 'Nothing to update.' });

export const changePasswordSchema = z.object({
  currentPassword: passwordInput,
  newPassword: passwordInput,
  confirmPassword: z.string(),
});

export const regenerateCodesSchema = z.object({ password: passwordInput });

export const deleteAccountSchema = z.object({
  confirm: z.literal('DELETE', { message: 'Type DELETE to confirm.' }),
  password: passwordInput,
});
