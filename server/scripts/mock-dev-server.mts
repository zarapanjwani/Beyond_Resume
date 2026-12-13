// Dev helper: runs the real API on :4000 with the AI provider network MOCKED. For UI testing only. Never used in production.
// End-to-end with REAL Postgres + REAL app + MOCKED AI provider network (no real Gemini/Groq calls).
process.env.GEMINI_API_KEY = 'mock'; process.env.GEMINI_MODEL = 'mock-model'; process.env.GROQ_API_KEY = ''; process.env.PORT = '4000';
const realFetch = globalThis.fetch;
const log: string[] = [];
const correctByText = new Map<string, number>();
let failTurns = false, failAll = false, qCounter = 0, turnCount = 0;
const gem = (text: string) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 });
const words = ['alpha','bravo','charlie','delta','echo','foxtrot','golf','hotel','india','juliet','kilo','lima','mike','november','oscar','papa','quebec','romeo','sierra','tango','uniform','victor','whiskey','xray','yankee','zulu'];
const uniq = (n: number) => `${words[n % 26]} ${words[(n * 7 + 3) % 26]} ${words[(n * 11 + 5) % 26]} ${words[(n * 5 + 1) % 26]} ${n}`;

globalThis.fetch = (async (url: any, init: any) => {
  const u = String(url);
  if (!u.includes('generativelanguage.googleapis.com')) return realFetch(url, init);
  if (failAll) return new Response('{"error":"down"}', { status: 503 });
  const body = JSON.parse(init.body);
  const system: string = body.systemInstruction.parts[0].text;
  const userText: string = body.contents.map((c: any) => c.parts[0].text).join('\n');
  const data = (() => { const m = userText.match(/<user_data>\n([\s\S]*?)\n<\/user_data>/); return m ? JSON.parse(m[1]!) : {}; })();
  if (u.includes('streamGenerateContent')) {
    const enc = new TextEncoder();
    const chunks = ['Hello! ', 'Focus on your SQL projects first.'];
    const stream = new ReadableStream({ start(c) { chunks.forEach((t) => c.enqueue(enc.encode(`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: t }] } }] })}\n\n`))); c.close(); } });
    log.push('chat-stream ctx:' + system.includes('<candidate_context>'));
    return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  }
  if (system.includes('design a 30-question aptitude test')) return gem(JSON.stringify({ categories: [{ name: 'Logic', count: 10 }, { name: 'Math', count: 10 }, { name: 'SQL', count: 10 }] }));
  if (system.includes('write multiple-choice aptitude questions')) {
    const qs: any[] = [];
    for (const w of data.write) for (let i = 0; i < w.count; i++) {
      const n = ++qCounter; const ci = n % 4; const text = `${w.category}: ${uniq(n)}?`;
      correctByText.set(text, ci);
      qs.push({ category: w.category, question: text, options: [0,1,2,3].map((k) => `opt${n}_${k}`), correctIndex: ci, explanation: `Because ${n}`, difficulty: 'intermediate', complexity: ['short','medium','complex'][n % 3] });
    }
    return gem(JSON.stringify({ questions: qs }));
  }
  if (system.includes('strict examiner')) {
    return gem(JSON.stringify({ answers: data.questions.map((q: any) => ({ index: q.index, answerIndex: correctByText.get(q.question) ?? -1, ambiguous: q.index === 1 })) }));
  }
  if (system.includes('OPENING question of a technical round')) return gem(JSON.stringify({ question: 'Explain how a SQL index works and why you would add one.', complexity: 'medium', topic: 'SQL', keyConcepts: ['index', 'b-tree', 'query', 'performance'], expectedPoints: ['speeds reads'], reason: 'open' }));
  if (system.includes('OPENING question of a behavioural round')) return gem(JSON.stringify({ question: 'Tell me about yourself and why this role.', complexity: 'medium', topic: 'Introduction', keyConcepts: ['background', 'motivation'], expectedPoints: [], reason: 'open' }));
  if (system.includes('technical interviewer. You receive') || system.includes('HR interviewer. You receive')) {
    turnCount++;
    if (failTurns) return new Response('{"error":"down"}', { status: 503 });
    const isHr = system.includes('HR interviewer');
    const ans: string = data.latestAnswer;
    const quote = ans.split(/\s+/).slice(0, 4).join(' ');
    const d = (s: number) => ({ score: s, evidence: quote });
    const evaluation = isHr
      ? { answer_text_normalized: ans, clarity: d(1.5), relevance: d(1), structure: d(1), ownership: d(1), examples: d(1), decision: d(0.5), professionalism: d(0.5), summary: 'Clear answer.', what_went_well: ['Clear'], what_was_missing: ['STAR'], how_to_improve: ['Add result'] }
      : { answer_text_normalized: ans, correctness: d(2.5), conceptual: d(2), practical: d(1), depth: d(1), relevance: d(1), summary: 'Reasonable.', what_went_well: ['Knows indexes'], what_was_missing: ['b-tree'], how_to_improve: ['Mention b-tree'] };
    const asked = data.limits.questionsAskedSoFar;
    const end = asked >= (isHr ? 3 : 5);
    const next = end ? { action: 'end', question: '', complexity: 'short', topic: '', keyConcepts: [], expectedPoints: [], reason: 'done' }
      : { action: asked % 2 ? 'new_topic' : 'follow_up', question: `Follow up ${uniq(asked + 100)} about ${isHr ? 'ownership' : 'SQL database design'}?`, complexity: 'short', topic: isHr ? 'Ownership' : 'SQL', keyConcepts: ['database'], expectedPoints: [], reason: 'probe' };
    return gem(JSON.stringify({ evaluation, next }));
  }
  if (system.includes('write the summary of a mock interview')) return gem(JSON.stringify({ overview: 'Decent attempt.', strengths: ['SQL basics'], weaknesses: ['Depth'], improvementAreas: ['Practise indexing'], studyTopics: ['B-tree'], nextSteps: ['Retake'] }));
  if (system.includes('You read a job description (JD)')) return gem(JSON.stringify({ looks_like_jd: true, jobTitle: 'Django Developer', requiredSkills: ['SQL', 'Django', 'React'], preferredSkills: ['Docker'], responsibilities: ['Build APIs'], experienceRequired: '0-2 years' }));
  if (system.includes('career coach explaining how well')) return gem(JSON.stringify({ strengths: ['SQL skills and the Chatly project support this job'], skillGaps: [{ skill: 'Django', why: 'The job builds on Django.' }], improvementAreas: ['Learn Django basics'], resumeSuggestions: ['Describe what you did in Chatly'], summary: 'You match part of this job and can close the gap.' }));
  if (system.includes('careful resume editor')) return gem(JSON.stringify({ summary: 'Fresher with SQL, React and Node.js skills and a project called Chatly.', projects: (data.projects ?? []).map((p: any) => ({ index: p.index, description: 'Built a chat app using React and Node.js.' })), experience: [], achievements: [] }));
  return new Response('{"error":"unmocked"}', { status: 500 });
}) as any;

const { createApp } = await import('../src/app.js');
const { runMigrations } = await import('../src/db/migrate.js');
await runMigrations();
createApp().listen(4000, () => console.log('MOCK-AI dev server on :4000'));
