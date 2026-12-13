export const letter = (i: number) => String.fromCharCode(65 + i);
export const scoreTone = (s: number | null) => (s === null ? 'neutral' : s >= 70 ? 'success' : s >= 40 ? 'warning' : 'danger') as 'neutral' | 'success' | 'warning' | 'danger';

import { S } from '@/content/strings';
import type { RoundType } from '@/services/types';

/** Name of a round. A non-technical role has one round, shown as "Role interview". */
export const roundName = (type: RoundType, category?: 'technical' | 'non_technical') => (category === 'non_technical' && type === 'technical' ? S.interview.roleRound : S.interview.rounds[type]);
