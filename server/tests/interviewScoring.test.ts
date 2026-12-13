import { describe, expect, it } from 'vitest';
import {
  applyVerification, aptitudeScore, basicScore, dedupeQuestions, durationFor, enforceAction, HR_RUBRIC, isAbandoned, isExpired, isValidMcq, isWithinGrace,
  overallScore, roundScore, scoreMcq, scoreRubric, selectByPlan, shuffleMcq, TECH_RUBRIC, validateNextQuestion, validatePlan, verifyEvidence,
} from '../src/services/interview/scoring.js';
import { basicSummary, compareSides, focusAreas } from '../src/services/interview/breakdown.js';

const answer = 'A primary key uniquely identifies each row and an index speeds up lookups on a column';
const dims = (e: string, s = 1) => Object.fromEntries(TECH_RUBRIC.map((d) => [d.key, { score: d.max * s, evidence: e }]));

describe('timers', () => {
  const deadline = new Date('2026-01-01T10:00:40Z');
  it('accepts answers up to 5 seconds late', () => {
    expect(isWithinGrace(deadline, new Date('2026-01-01T10:00:44Z'))).toBe(true);
    expect(isWithinGrace(deadline, new Date('2026-01-01T10:00:46Z'))).toBe(false);
    expect(isExpired(deadline, new Date('2026-01-01T10:00:46Z'))).toBe(true);
  });
  it('maps complexity to 30/40/60 seconds', () => {
    expect([durationFor('short'), durationFor('medium'), durationFor('complex')]).toEqual([30, 40, 60]);
  });
  it('abandons after 24 hours', () => {
    expect(isAbandoned(new Date('2026-01-01T00:00:00Z'), new Date('2026-01-02T00:00:01Z'))).toBe(true);
    expect(isAbandoned(new Date('2026-01-01T00:00:00Z'), new Date('2026-01-01T23:00:00Z'))).toBe(false);
  });
});

describe('evidence verification', () => {
  it('finds a quote inside the answer, ignoring case and punctuation', () => {
    expect(verifyEvidence('primary key uniquely identifies each row', answer)).toBe(true);
    expect(verifyEvidence('Primary key, uniquely identifies EACH row!', answer)).toBe(true);
  });
  it('rejects invented or too short quotes', () => {
    expect(verifyEvidence('foreign keys enforce integrity', answer)).toBe(false);
    expect(verifyEvidence('index', answer)).toBe(false);
    expect(verifyEvidence('', answer)).toBe(false);
  });
  it('also accepts the normalised English text', () => {
    expect(verifyEvidence('keeps data safe always', 'ye data safe rakhta hai', 'it keeps data safe always')).toBe(true);
  });
});

describe('scoreRubric', () => {
  it('gives 10 when every dimension is full and verified', () => {
    const r = scoreRubric(TECH_RUBRIC, dims('primary key uniquely identifies each row'), answer);
    expect(r.score).toBe(10);
    expect(r.mode).toBe('ai');
  });
  it('excludes dimensions without a verified quote from numerator AND denominator, then scales to 10', () => {
    const raw = dims('primary key uniquely identifies each row');
    raw.depth = { score: 1.5, evidence: 'this quote is not in the answer at all' };
    raw.practical = { score: 0.75, evidence: 'index speeds up lookups' };
    const r = scoreRubric(TECH_RUBRIC, raw, answer);
    expect(r.dimensions.find((d) => d.key === 'depth')?.status).toBe('insufficient_evidence');
    // scored: correctness 3.5 + conceptual 2.5 + practical .75 + relevance 1 = 7.75 of 8.5
    expect(r.score).toBeCloseTo((7.75 / 8.5) * 10, 1);
  });
  it('marks the question insufficient when nothing positive can be verified', () => {
    const r = scoreRubric(TECH_RUBRIC, dims('totally made up words here'), answer);
    expect(r.score).toBeNull();
    expect(r.mode).toBe('insufficient');
  });
  it('allows an honest all-zero score without quotes', () => {
    const raw = Object.fromEntries(TECH_RUBRIC.map((d) => [d.key, { score: 0, evidence: '' }]));
    const r = scoreRubric(TECH_RUBRIC, raw, 'I do not know');
    expect(r.score).toBe(0);
    expect(r.mode).toBe('ai');
  });
  it('clamps scores to the dimension maximum', () => {
    const raw = Object.fromEntries(HR_RUBRIC.map((d) => [d.key, { score: 99, evidence: 'primary key uniquely identifies each row' }]));
    expect(scoreRubric(HR_RUBRIC, raw, answer).score).toBe(10);
  });
});

describe('basic scoring', () => {
  it('scores share of concepts and caps at 60%', () => {
    const all = basicScore('Indexes speed up queries using a B-tree on a column', ['index', 'query', 'b-tree', 'column']);
    expect(all.score).toBe(6);
    const half = basicScore('An index helps', ['index', 'b-tree']);
    expect(half.score).toBe(3);
    expect(half.missed).toEqual(['b-tree']);
  });
  it('gives 0 for an empty answer', () => {
    expect(basicScore('   ', ['index']).score).toBe(0);
  });
});

describe('round and overall scores', () => {
  it('round score excludes insufficient questions', () => {
    expect(roundScore([10, 5, null])).toBe(75);
    expect(roundScore([null, null])).toBeNull();
    expect(roundScore([])).toBeNull();
  });
  it('aptitude is correct/30', () => {
    expect(aptitudeScore(24)).toBe(80);
    expect(aptitudeScore(0)).toBe(0);
  });
  it('overall counts completed rounds only and never zero-fills the rest', () => {
    expect(overallScore([{ status: 'completed', score: 80 }, { status: 'completed', score: 60 }, { status: 'incomplete', score: 20 }, { status: 'not_attempted', score: null }, { status: 'failed_system', score: null }])).toBe(70);
    expect(overallScore([{ status: 'incomplete', score: 50 }])).toBeNull();
  });
});

describe('flow limits', () => {
  const st = (asked: number, f = 0, topics: string[] = ['a', 'b', 'c']) => ({ asked, followUpsOnTopic: f, topics });
  it('ignores end before the minimum (technical 5, HR 3)', () => {
    expect(enforceAction('end', 'technical', st(3))).not.toBe('end');
    expect(enforceAction('end', 'technical', st(5))).toBe('end');
    expect(enforceAction('end', 'hr', st(2))).not.toBe('end');
    expect(enforceAction('end', 'hr', st(3))).toBe('end');
  });
  it('always ends at the maximum', () => {
    expect(enforceAction('follow_up', 'technical', st(8))).toBe('end');
    expect(enforceAction('new_topic', 'hr', st(5))).toBe('end');
  });
  it('allows at most 3 follow-ups on one topic', () => {
    expect(enforceAction('follow_up', 'technical', st(4, 3))).toBe('new_topic');
    expect(enforceAction('follow_up', 'technical', st(4, 2))).toBe('follow_up');
  });
  it('forces a second topic in technical rounds', () => {
    expect(enforceAction('follow_up', 'technical', st(3, 2, ['sql', 'sql', 'sql']))).toBe('new_topic');
  });
});

describe('question validation', () => {
  it('rejects empty, long, repeated and off-topic questions', () => {
    expect(validateNextQuestion({ question: '', topic: 'SQL' }, [], null)).toMatch(/empty/);
    expect(validateNextQuestion({ question: 'x'.repeat(301), topic: 'SQL' }, [], null)).toMatch(/300/);
    expect(validateNextQuestion({ question: 'What is a primary key in SQL?', topic: 'SQL' }, ['What is a primary key in SQL?'], null)).toMatch(/repeats/);
    expect(validateNextQuestion({ question: 'Explain photosynthesis', topic: 'Biology' }, [], ['React', 'Node.js', 'Backend Developer'])).toMatch(/topic/);
  });
  it('accepts a relevant topic by shared words', () => {
    expect(validateNextQuestion({ question: 'How do you design a schema?', topic: 'Database design' }, [], ['Database Systems', 'React'])).toBeNull();
    expect(validateNextQuestion({ question: 'Why use hooks?', topic: 'React' }, [], ['React'])).toBeNull();
  });
});

describe('aptitude preparation rules', () => {
  const mk = (i: number, cat = 'Logic', correct = 0) => ({ category: cat, question: `Question number ${i} about ${cat} topic ${'x'.repeat(i)}`, options: [`a${i}`, `b${i}`, `c${i}`, `d${i}`], correctIndex: correct, explanation: 'because', complexity: 'medium' as const });
  it('validates plan totals', () => {
    expect(validatePlan([{ name: 'A', count: 15 }, { name: 'B', count: 15 }])).toBeNull();
    expect(validatePlan([{ name: 'A', count: 15 }, { name: 'B', count: 10 }])).toMatch(/30/);
    expect(validatePlan([{ name: 'A', count: 15 }, { name: 'a', count: 15 }])).toMatch(/unique/);
  });
  it('rejects bad MCQs', () => {
    expect(isValidMcq(mk(1))).toBe(true);
    expect(isValidMcq({ ...mk(1), options: ['a', 'a', 'b', 'c'] })).toBe(false);
    expect(isValidMcq({ ...mk(1), options: ['a', 'b', 'c', 'All of the above'] })).toBe(false);
  });
  it('keeps only questions where the independent solver agrees and nothing is ambiguous', () => {
    const list = [mk(1, 'L', 0), mk(2, 'L', 1), mk(3, 'L', 2), mk(4, 'L', 3)];
    const kept = applyVerification(list, [
      { index: 0, answerIndex: 0, ambiguous: false },
      { index: 1, answerIndex: 2, ambiguous: false }, // disagrees
      { index: 2, answerIndex: 2, ambiguous: true }, // ambiguous
      // index 3 missing, not verified
    ]);
    expect(kept).toEqual([list[0]]);
  });
  it('removes near duplicates', () => {
    expect(dedupeQuestions([{ question: 'What is the time complexity of binary search?' }, { question: 'What is the time complexity of binary search' }, { question: 'Name a sorting algorithm' }])).toHaveLength(2);
  });
  it('selects per category and tops up when a label is off', () => {
    const pool = [mk(1, 'A'), mk(2, 'A'), mk(3, 'B'), mk(4, 'C')];
    const r = selectByPlan(pool, [{ name: 'A', count: 2 }, { name: 'B', count: 2 }]);
    expect(r.picked).toHaveLength(4);
    expect(selectByPlan(pool, [{ name: 'A', count: 5 }]).shortBy).toBe(1);
  });
  it('shuffling keeps the right answer pointing at the same text', () => {
    for (let i = 0; i < 50; i++) {
      const q = mk(i, 'L', i % 4);
      const s = shuffleMcq(q);
      expect(s.options[s.correctIndex]).toBe(q.options[q.correctIndex]);
      expect([...s.options].sort()).toEqual([...q.options].sort());
    }
  });
  it('scores one mark per correct answer and none for blank', () => {
    expect(scoreMcq(2, 2)).toBe(1);
    expect(scoreMcq(1, 2)).toBe(0);
    expect(scoreMcq(null, 2)).toBe(0);
  });
});

describe('summaries, focus areas, compare', () => {
  it('builds a rule-based basic summary from the weakest and strongest areas', () => {
    const s = basicSummary('technical', [{ name: 'SQL', value: 85, count: 2 }, { name: 'React', value: 30, count: 2 }], ['hooks'], 58);
    expect(s.mode).toBe('basic');
    expect(s.strengths[0]).toContain('SQL');
    expect(s.weaknesses[0]).toContain('React');
    expect(s.studyTopics).toContain('hooks');
  });
  it('focus areas count weak categories and missed concepts across sessions', () => {
    const d = { rounds: [{ type: 'technical' as const, status: 'completed', slices: [{ name: 'SQL', value: 40, count: 2 }], missed: ['joins'] }] };
    const f = focusAreas([d, d, { rounds: [{ type: 'hr' as const, status: 'not_attempted', slices: [{ name: 'X', value: 0, count: 1 }], missed: [] }] }]);
    expect(f[0]).toMatchObject({ times: 2 });
    expect(f.find((x) => x.name === 'X')).toBeUndefined();
  });
  it('compare lists what improved and dropped', () => {
    const r = compareSides({ score: 50, slices: [{ name: 'SQL', value: 40, count: 1 }, { name: 'React', value: 80, count: 1 }] }, { score: 60, slices: [{ name: 'SQL', value: 70, count: 1 }, { name: 'React', value: 60, count: 1 }] });
    expect(r.overallDiff).toBe(10);
    expect(r.changes.some((c) => c.includes('SQL improved'))).toBe(true);
    expect(r.changes.some((c) => c.includes('React dropped'))).toBe(true);
  });
});
