import { AppError } from '../utils/errors.js';
import { logger } from '../config/logger.js';
import type { RefundReason } from '../config/credits.js';
import { refundCharge } from './creditsService.js';

export const refundReasonFor = (err: unknown): RefundReason => {
  const code = err instanceof AppError ? err.code : undefined;
  if (code === 'AI_UNAVAILABLE') return 'AI_UNAVAILABLE';
  if (code === 'AI_INVALID_OUTPUT') return 'AI_INVALID_OUTPUT';
  return 'SERVER_ERROR';
};

/**
 * Refund a charge because the failure is ours (PRD 9.4) and build the error to show.
 * The returned error carries `details.refunded` and the toast text for the client.
 */
export async function refundAndWrap(chargeTxId: string, err: unknown, message = 'Something went wrong on our side. We refunded your credits. Please try again.'): Promise<AppError> {
  const reason = refundReasonFor(err);
  try {
    const r = await refundCharge(chargeTxId, reason);
    const code = err instanceof AppError ? err.code : 'INTERNAL';
    return new AppError(code, message, { details: { refunded: r.refunded, refundMessage: r.message }, status: err instanceof AppError ? err.status : 500 });
  } catch (refundErr) {
    logger.error({ err: refundErr }, 'Refund failed');
    return err instanceof AppError ? err : new AppError('INTERNAL', 'Something went wrong. Check your credits.');
  }
}
