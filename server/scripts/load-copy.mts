// One "Vercel copy" for the load test (load60.mts): the real Vercel handler, the real database,
// a fake AI (no Gemini/Groq calls, no quota used). Started by load60.mts with the database settings.
const port = Number(process.argv[2]);
process.env.GEMINI_API_KEY = 'mock'; process.env.GEMINI_MODEL = 'mock-model';
process.env.GROQ_API_KEY = ''; process.env.GEMINI_API_KEY_2 = ''; process.env.GROQ_API_KEY_2 = '';
process.env.DISCOVERY_ENABLED = 'false';

const realFetch = globalThis.fetch;
const gem = (text: string) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 });
let n = 0;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
globalThis.fetch = (async (url: any, init: any) => {
  const u = String(url);
  if (!u.includes('generativelanguage.googleapis.com')) return realFetch(url, init);
  await sleep(300 + Math.random() * 700); // a real AI call takes time; keeps connections busy like real use
  const body = JSON.parse(init.body);
  const system: string = body.systemInstruction.parts[0].text;
  const userText: string = body.contents.map((c: any) => c.parts[0].text).join('\n');
  const data = (() => { const m = userText.match(/<user_data>\n([\s\S]*?)\n<\/user_data>/); return m ? JSON.parse(m[1]!) : {}; })();
  if (u.includes('streamGenerateContent')) {
    const enc = new TextEncoder();
    const stream = new ReadableStream({ start(c) { for (const t of ['Hello! ', 'Learn SQL ', 'and build one project.']) c.enqueue(enc.encode(`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: t }] } }] })}\n\n`)); c.close(); } });
    return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  }
  if (system.includes('design a 30-question aptitude test')) return gem(JSON.stringify({ categories: [{ name: 'Logic', count: 10 }, { name: 'Math', count: 10 }, { name: 'SQL', count: 10 }] }));
  if (system.includes('write multiple-choice aptitude questions')) {
    const qs: any[] = [];
    for (const w of data.write) for (let i = 0; i < w.count; i++) {
      const k = ++n;
      qs.push({ category: w.category, question: `${w.category} question ${port}-${k} about ${['trains', 'ratios', 'joins', 'logic'][k % 4]} number ${k * 7}?`, options: [0, 1, 2, 3].map((x) => `option ${k}-${x}`), correctIndex: k % 4, explanation: `Because ${k}`, difficulty: 'intermediate', complexity: ['short', 'medium', 'complex'][k % 3] });
    }
    return gem(JSON.stringify({ questions: qs }));
  }
  if (system.includes('strict examiner')) return gem(JSON.stringify({ answers: data.questions.map((q: any) => ({ index: q.index, answerIndex: Number(String(q.question).match(/-(\d+) about/)?.[1] ?? 0) % 4, ambiguous: false })) }));
  if (system.includes('OPENING question of a technical round')) return gem(JSON.stringify({ question: 'Explain how a SQL index works and why you would add one.', complexity: 'medium', topic: 'SQL', keyConcepts: ['index', 'b-tree', 'query'], expectedPoints: ['speeds reads'], reason: 'open' }));
  if (system.includes('OPENING question of a behavioural round')) return gem(JSON.stringify({ question: 'Tell me about yourself and why this role.', complexity: 'medium', topic: 'Introduction', keyConcepts: ['background', 'motivation'], expectedPoints: [], reason: 'open' }));
  if (system.includes('technical interviewer. You receive') || system.includes('HR interviewer. You receive')) {
    const isHr = system.includes('HR interviewer');
    const ans: string = data.latestAnswer;
    const d = (s: number) => ({ score: s, evidence: ans.split(/\s+/).slice(0, 4).join(' ') });
    const evaluation = isHr
      ? { answer_text_normalized: ans, clarity: d(1.5), relevance: d(1), structure: d(1), ownership: d(1), examples: d(1), decision: d(0.5), professionalism: d(0.5), summary: 'Clear.', what_went_well: ['Clear'], what_was_missing: ['STAR'], how_to_improve: ['Add result'] }
      : { answer_text_normalized: ans, correctness: d(2.5), conceptual: d(2), practical: d(1), depth: d(1), relevance: d(1), summary: 'Reasonable.', what_went_well: ['Knows indexes'], what_was_missing: ['b-tree'], how_to_improve: ['Mention b-tree'] };
    const asked = data.limits.questionsAskedSoFar;
    const end = asked >= (isHr ? 3 : 5);
    const next = end ? { action: 'end', question: '', complexity: 'short', topic: '', keyConcepts: [], expectedPoints: [], reason: 'done' }
      : { action: 'new_topic', question: `Follow up ${port}-${++n}: how would you design a ${isHr ? 'team plan' : 'database table'} number ${asked}?`, complexity: 'short', topic: isHr ? 'Ownership' : 'SQL', keyConcepts: ['database'], expectedPoints: [], reason: 'probe' };
    return gem(JSON.stringify({ evaluation, next }));
  }
  if (system.includes('write the summary of a mock interview')) return gem(JSON.stringify({ overview: 'Decent attempt.', strengths: ['SQL basics'], weaknesses: ['Depth'], improvementAreas: ['Practise indexing'], studyTopics: ['B-tree'], nextSteps: ['Retake'] }));
  if (system.includes('You read a job description (JD)')) return gem(JSON.stringify({ looks_like_jd: true, jobTitle: 'Django Developer', requiredSkills: ['SQL', 'Django', 'React'], preferredSkills: ['Docker'], responsibilities: ['Build APIs'], experienceRequired: '0-2 years' }));
  if (system.includes('career coach explaining how well')) return gem(JSON.stringify({ strengths: ['SQL skills support this job'], skillGaps: [{ skill: 'Django', why: 'The job builds on Django.' }], improvementAreas: ['Learn Django basics'], resumeSuggestions: ['Describe your project'], summary: 'You match part of this job.' }));
  return new Response('{"error":"unmocked"}', { status: 500 });
}) as any;

const { default: handler } = await import('../src/vercel.js');
const { createServer } = await import('node:http');
createServer((req, res) => handler(req, res)).listen(port, () => process.send?.('ready'));
