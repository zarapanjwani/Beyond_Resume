import type { InterviewSummary } from '../../ai/schemas/interview.js';
import { round1 } from '../../utils/text.js';

/** Pure helpers that turn stored per-question results into breakdowns, summaries, focus areas and comparisons. */

export type QLite = {
  kind: 'mcq' | 'open';
  category: string | null;
  topic: string | null;
  score: number | null;
  maxScore: number | null;
  evaluationMode: string | null;
  evaluation: {
    dimensions?: Array<{ key: string; label: string; score: number; max: number; status: string }>;
    whatWasMissing?: string[];
    missingConcepts?: string[];
    summary?: string;
  } | null;
};

export type Slice = { name: string; value: number; count: number };

export function aptitudeBreakdown(rows: QLite[]): Slice[] {
  const m = new Map<string, { correct: number; total: number }>();
  for (const r of rows) {
    const k = r.category ?? 'General';
    const e = m.get(k) ?? { correct: 0, total: 0 };
    e.total += 1;
    if (r.score === 1) e.correct += 1;
    m.set(k, e);
  }
  return [...m].map(([name, e]) => ({ name, value: round1((e.correct / e.total) * 100), count: e.total }));
}

/** Technical: average per topic as a percentage of the 10 marks. Insufficient-evidence questions are skipped. */
export function topicBreakdown(rows: QLite[]): Slice[] {
  const m = new Map<string, number[]>();
  for (const r of rows) {
    if (r.score === null) continue;
    const k = r.topic ?? 'General';
    m.set(k, [...(m.get(k) ?? []), (r.score / (r.maxScore || 10)) * 100]);
  }
  return [...m].map(([name, v]) => ({ name, value: round1(v.reduce((a, b) => a + b, 0) / v.length), count: v.length }));
}

/** Behavioural: average per rubric criterion (verified dimensions only). */
export function criteriaBreakdown(rows: QLite[]): Slice[] {
  const m = new Map<string, { s: number; max: number; n: number }>();
  for (const r of rows) {
    for (const d of r.evaluation?.dimensions ?? []) {
      if (d.status !== 'scored') continue;
      const e = m.get(d.label) ?? { s: 0, max: 0, n: 0 };
      e.s += d.score; e.max += d.max; e.n += 1;
      m.set(d.label, e);
    }
  }
  return [...m].filter(([, e]) => e.max > 0).map(([name, e]) => ({ name, value: round1((e.s / e.max) * 100), count: e.n }));
}

export function breakdownFor(type: 'aptitude' | 'technical' | 'hr', rows: QLite[]): Slice[] {
  return type === 'aptitude' ? aptitudeBreakdown(rows) : type === 'technical' ? topicBreakdown(rows) : criteriaBreakdown(rows);
}

export function missedConcepts(rows: QLite[], limit = 8): string[] {
  const count = new Map<string, number>();
  for (const r of rows) for (const c of r.evaluation?.missingConcepts ?? []) count.set(c, (count.get(c) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([c]) => c);
}

export type BasicSummary = InterviewSummary & { mode: 'basic' };

/** Rule-based summary used when the AI summary call fails. Labelled "Basic summary" in the UI. */
export function basicSummary(type: 'aptitude' | 'technical' | 'hr', slices: Slice[], missed: string[], score: number | null): BasicSummary {
  const sorted = [...slices].sort((a, b) => b.value - a.value);
  const strong = sorted.filter((s) => s.value >= 70).slice(0, 3);
  const weak = [...sorted].reverse().filter((s) => s.value < 60).slice(0, 3);
  const label = type === 'aptitude' ? 'Aptitude' : type === 'technical' ? 'Technical' : 'Behavioural';
  return {
    mode: 'basic',
    overview: score === null ? `${label} round finished. There was not enough evidence to give a score.` : `${label} round score: ${score} out of 100.`,
    strengths: strong.map((s) => `${s.name}: ${s.value}%`),
    weaknesses: weak.map((s) => `${s.name}: ${s.value}%`),
    improvementAreas: weak.map((s) => `Practise ${s.name}`),
    studyTopics: [...new Set([...weak.map((s) => s.name), ...missed])].slice(0, 8),
    nextSteps: weak.length ? [`Revise ${weak[0]!.name} first, then retake this round.`] : ['Retake the round at a higher difficulty to keep improving.'],
  };
}

export type SessionDigest = { rounds: Array<{ type: 'aptitude' | 'technical' | 'hr'; status: string; slices: Slice[]; missed: string[] }> };

/** Focus areas from the most frequent weak categories and missed concepts of the last sessions (PRD 16.12). */
export function focusAreas(digests: SessionDigest[], limit = 6): Array<{ name: string; kind: 'weak_area' | 'missed_concept'; times: number }> {
  const weak = new Map<string, number>();
  const missed = new Map<string, number>();
  for (const d of digests) for (const r of d.rounds) {
    if (r.status !== 'completed' && r.status !== 'incomplete') continue;
    for (const s of r.slices) if (s.value < 60) weak.set(s.name, (weak.get(s.name) ?? 0) + 1);
    for (const c of r.missed) missed.set(c, (missed.get(c) ?? 0) + 1);
  }
  const rows = [
    ...[...weak].map(([name, times]) => ({ name, kind: 'weak_area' as const, times })),
    ...[...missed].map(([name, times]) => ({ name, kind: 'missed_concept' as const, times })),
  ];
  return rows.sort((a, b) => b.times - a.times).slice(0, limit);
}

export type CompareSide = { score: number | null; slices: Slice[] };

/** Rule-based "what improved or dropped" between two attempts of the same round type. */
export function compareSides(a: CompareSide, b: CompareSide) {
  const bm = new Map(b.slices.map((s) => [s.name, s.value]));
  const rows = a.slices.filter((s) => bm.has(s.name)).map((s) => ({ name: s.name, a: s.value, b: bm.get(s.name)!, diff: round1(bm.get(s.name)! - s.value) }));
  const overall = a.score !== null && b.score !== null ? round1(b.score - a.score) : null;
  const changes: string[] = [];
  if (overall !== null) changes.push(overall > 0 ? `Overall score improved by ${overall} points.` : overall < 0 ? `Overall score dropped by ${Math.abs(overall)} points.` : 'Overall score stayed the same.');
  for (const r of rows.filter((x) => Math.abs(x.diff) >= 10).sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff)).slice(0, 5)) {
    changes.push(`${r.name} ${r.diff > 0 ? 'improved' : 'dropped'} by ${Math.abs(r.diff)} points (${r.a}% to ${r.b}%).`);
  }
  return { overallDiff: overall, categories: rows, changes };
}
