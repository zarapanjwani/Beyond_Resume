/** Single source of truth for credit costs (PRD 9.1). */
export const STARTING_CREDITS = 200;
export const REFILL_TARGET = 200;

/**
 * Two limits run together:
 * - monthly pool of 200 credits (tops up on the 1st, IST),
 * - daily allowance of 50 credits that resets every midnight IST.
 * The daily allowance never carries over: an unused day is simply lost, so a
 * user can never hold more than 50 credits of spending power for one day.
 */
export const DAILY_LIMIT = 50;

export const CREDIT_COSTS = {
  INTERVIEW_APTITUDE: 10,
  INTERVIEW_TECHNICAL: 10,
  INTERVIEW_HR: 10,
  RESUME_AI_BUILD: 5,
  JD_MATCH: 5,
} as const;

export type CreditAction = keyof typeof CREDIT_COSTS;

export const ACTION_LABELS: Record<CreditAction, string> = {
  INTERVIEW_APTITUDE: 'Interview: Aptitude round',
  INTERVIEW_TECHNICAL: 'Interview: Technical round',
  INTERVIEW_HR: 'Interview: HR round',
  RESUME_AI_BUILD: 'Resume polish',
  JD_MATCH: 'JD matching',
};

export type RefundReason =
  | 'AI_UNAVAILABLE'
  | 'AI_INVALID_OUTPUT'
  | 'SERVER_ERROR'
  | 'SESSION_START_FAILED'
  | 'EVALUATION_FAILED';

export const REFUND_REASON_TEXT: Record<RefundReason, string> = {
  AI_UNAVAILABLE: 'the service was busy',
  AI_INVALID_OUTPUT: 'the result could not be used',
  SERVER_ERROR: 'of a temporary problem',
  SESSION_START_FAILED: 'the session could not start',
  EVALUATION_FAILED: 'the evaluation failed',
};
