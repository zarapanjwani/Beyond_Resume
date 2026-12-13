import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { z } from 'zod';
import { logger } from '../config/logger.js';

const item = z.object({
  id: z.string().min(1),
  question: z.string().min(1).max(300),
  complexity: z.enum(['short', 'medium', 'complex']),
  keyConcepts: z.array(z.string()).default([]),
  followUps: z.array(z.string().max(300)).default([]),
});
const fileSchema = z.object({ hr: z.array(item), technical: z.record(z.string(), z.array(item)) });
export type FallbackQuestion = z.infer<typeof item>;

let cache: z.infer<typeof fileSchema> | null = null;

/** Loaded once. Adding technical questions per role later needs only a JSON edit (PRD 16.9.1). */
function load() {
  if (cache) return cache;
  const path = join(dirname(fileURLToPath(import.meta.url)), 'fallbackQuestions.json');
  try {
    cache = fileSchema.parse(JSON.parse(readFileSync(path, 'utf8')));
  } catch (err) {
    logger.error({ err }, 'fallbackQuestions.json is invalid, using empty fallback set');
    cache = { hr: [], technical: {} };
  }
  return cache;
}

export const roleSlug = (role: string) => role.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export const getFallbackHr = (): FallbackQuestion[] => load().hr;
export const getFallbackTechnical = (role: string): FallbackQuestion[] => load().technical[roleSlug(role)] ?? [];
/** Test hook. */
export const _resetFallbackCache = () => { cache = null; };
