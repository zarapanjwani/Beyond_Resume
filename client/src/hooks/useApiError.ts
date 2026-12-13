import { useCallback } from 'react';
import { ApiError } from '@/services/api';
import { S } from '@/content/strings';
import { useToast } from '@/components/ui';

/** Codes whose server text is about our internals; the user gets a plain, calm message instead. */
const FRIENDLY: Record<string, string> = {
  AI_UNAVAILABLE: S.common.busyError,
  AI_INVALID_OUTPUT: S.common.retryError,
  BUSY: S.common.busyError,
  INTERNAL: S.common.somethingWrong,
};

/** One place to turn any error into friendly text. Refund notes are appended when the server refunded credits. */
export function errorText(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.code === 'NETWORK') return S.common.networkError;
    const base = FRIENDLY[err.code] ?? err.message;
    return err.refundMessage ? `${base} ${err.refundMessage}` : base;
  }
  return S.common.somethingWrong;
}
/** Same mapping for an error that arrives as a bare code and message (the chat stream). */
export const friendlyMessage = (code: string | undefined, message: string) => (code && FRIENDLY[code]) || message;

export function useErrorToast() {
  const { error } = useToast();
  return useCallback((err: unknown) => error(errorText(err)), [error]);
}
