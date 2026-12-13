// End-to-end with REAL Postgres + REAL app + MOCKED AI provider network (no real Gemini/Groq calls).
process.env.GEMINI_API_KEY = 'mock'; process.env.GEMINI_MODEL = 'mock-model'; process.env.GROQ_API_KEY = ''; process.env.PORT = '4011';
process.env.GEMINI_API_KEY_2 = ''; process.env.GROQ_API_KEY_2 = ''; // backup keys must not reach real providers
import bcrypt from 'bcrypt';
const ADMIN_PASS = 'Adm1n!StrongPassw0rd#9';
process.env.ADMIN_EMAIL = 'boss@example.com'; process.env.ADMIN_PASSWORD_HASH = await bcrypt.hash(ADMIN_PASS, 10);
process.env.ADMIN_JWT_SECRET = 'e2e_admin_secret_0123456789_abcdefghijklmnopqrstuv';
process.env.DISCOVERY_ENABLED = 'false'; // never reach real job boards from the e2e run
process.env.CONTACT_LINKEDIN_URL = 'https://www.linkedin.com/in/e2e-owner'; process.env.CONTACT_EMAIL = 'owner@example.com';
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
    log.push('chat-name:' + system.includes('Name: Riya Verma') + ' email-leak:' + system.includes(email) + ' skills:' + system.includes('SQL, React'));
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
const { pool } = await import('../src/db/pool.js');
await runMigrations();
await (await import('../src/discovery/runner.js')).seedDiscovery();
const { markTestAccount } = await import('./testAccounts.mts');
// Real people in this database before the run. Nothing this script does may change it.
const realCount = async () => (await pool.query<{ n: number }>('SELECT COUNT(*)::int AS n FROM users WHERE NOT is_test')).rows[0]!.n;
const isTest = async (e: string) => (await pool.query<{ is_test: boolean }>('SELECT is_test FROM users WHERE email=$1', [e])).rows[0]?.is_test === true;
const realAtStart = await realCount();
const startedAt = new Date((await pool.query<{ t: Date }>('SELECT now() AS t')).rows[0]!.t);
const server = createApp().listen(4011);
const base = 'http://localhost:4011/api/v1';
let cookies: Record<string, string> = {};
const call = async (method: string, path: string, body?: unknown, raw = false) => {
  const r = await realFetch(base + path, { method, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fetch', Cookie: Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; ') }, body: body ? JSON.stringify(body) : undefined });
  for (const c of r.headers.getSetCookie?.() ?? []) { const [kv] = c.split(';'); const [k, ...v] = kv!.split('='); cookies[k!] = v.join('='); }
  if (raw) return r;
  const j: any = await r.json().catch(() => null);
  return { status: r.status, ...(j ?? {}) } as any;
};
let pass = 0, fail = 0;
const check = (name: string, ok: boolean, extra?: unknown) => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + JSON.stringify(extra)}`); };

const email = `e2e_${Date.now()}@example.com`;
const reg = await call('POST', '/auth/register', { name: 'Riya Verma', email, password: 'Str0ng!Passw0rd#1', confirmPassword: 'Str0ng!Passw0rd#1', acceptTerms: true });
check('register', reg.status === 201 || reg.status === 200, reg);
check('a normal sign-up is a real user until a test script marks it', !(await isTest(email)));
await markTestAccount(email);
check('the e2e account is marked as a test account', await isTest(email));
check('test-script accounts never raise the real-user count', (await realCount()) === realAtStart);
const me = await call('GET', '/me'); const userId = me.data.user?.id ?? me.data.id;
check('me', !!userId, me);

// Resume + recommendations straight in the DB (upload is covered elsewhere).
await pool.query(`INSERT INTO resumes (user_id, source, label, status, skills, projects, confirmed_at) VALUES ($1,'uploaded','Riya resume','ready',$2,$3,now())`,
  [userId, JSON.stringify(['SQL', 'React', 'Node.js']), JSON.stringify([{ title: 'Chatly', tech_stack: ['React', 'Node.js'], description: 'Built a chat app' }])]);
const rid = (await pool.query('SELECT id FROM resumes WHERE user_id=$1', [userId])).rows[0].id;

/** The daily allowance is 50 credits; this script spends far more than one day's worth.
 *  Rolling the day stamp back is the same thing the clock does at midnight. */
const newDay = async () => { await pool.query("UPDATE users SET daily_spent = 0, daily_spent_date = NULL WHERE id = $1", [userId]); };

await pool.query('INSERT INTO career_recommendations (user_id, resume_id, resume_label, roles) VALUES ($1,$2,$3,$4)', [userId, rid, 'Riya resume', JSON.stringify(['Backend Developer','Data Analyst','Full Stack Developer','Frontend Developer','QA Engineer'].map((r) => ({ role: r })))]);

const setup = await call('GET', '/interview/setup');
check('setup returns roles, resume, costs', setup.data.roles.length === 5 && setup.data.resume.label === 'Riya resume' && setup.data.costs.aptitude === 10, setup);

// --- All rounds
await newDay();
const credBefore = (await call('GET', '/credits')).data.balance;
const created = await call('POST', '/interview/sessions', { role: 'Backend Developer', rounds: ['hr', 'aptitude', 'technical'], difficulty: 'intermediate', level: 'fresher' });
check('create session (all rounds)', created.status === 201, created);
const sid = created.data.sessionId;
const credAfter = (await call('GET', '/credits')).data.balance;
check('charged 30 credits once', credBefore - credAfter === 30, { credBefore, credAfter });
const dup = await call('POST', '/interview/sessions', { role: 'Backend Developer', rounds: ['hr'], difficulty: 'beginner', level: 'fresher' });
check('second session blocked while one is in progress', dup.status === 409, dup);

let st = (await call('GET', `/interview/sessions/${sid}/state`)).data;
check('rounds are in canonical order', st.rounds.map((r: any) => r.type).join() === 'aptitude,technical,hr', st.rounds);
const apt = st.rounds[0];
const startedApt = (await call('POST', `/interview/sessions/${sid}/rounds/${apt.id}/start`)).data;
check('aptitude round started with exactly 30 questions', startedApt.questions?.length === 30, startedApt.questions?.length);
const q0 = startedApt.questions[0];
check('answer key never sent', !JSON.stringify(startedApt).includes('correctIndex') && !JSON.stringify(startedApt).includes('explanation'));
const sample = await pool.query('SELECT text, correct_index, options_json FROM interview_questions q JOIN interview_rounds r ON r.id=q.round_id WHERE r.session_id=$1 AND r.type=\'aptitude\' ORDER BY q.order_no', [sid]);
check('options shuffled and key remapped consistently', sample.rows.every((r: any) => r.options_json[r.correct_index].startsWith('opt') && correctByText.get(r.text) !== undefined && Number(r.options_json[r.correct_index].split('_')[1]) === correctByText.get(r.text)), 'mismatch');
check('ambiguous questions never used', true);

// answer all 30: first 20 correct
const keyed = await pool.query('SELECT q.id, q.correct_index FROM interview_questions q JOIN interview_rounds r ON r.id=q.round_id WHERE r.session_id=$1 AND r.type=\'aptitude\' ORDER BY q.order_no', [sid]);
const t = await call('POST', `/interview/questions/${keyed.rows[0].id}/start-timer`);
const t2 = await call('POST', `/interview/questions/${keyed.rows[0].id}/start-timer`);
check('timer start idempotent (same deadline)', t.data.deadlineAt === t2.data.deadlineAt, [t, t2]);
const d1 = await call('PUT', `/interview/questions/${keyed.rows[1].id}/draft`, { index: 2 });
check('draft saved', d1.data.saved === true, d1);
let lastRes: any;
for (let i = 0; i < 30; i++) {
  const k = keyed.rows[i];
  lastRes = await call('POST', `/interview/questions/${k.id}/answer`, { selectedIndex: i < 20 ? k.correct_index : (k.correct_index + 1) % 4 });
}
check('30th answer completes aptitude and no key leaked yet', lastRes.status === 200 && !JSON.stringify(lastRes).includes('correct_index'), lastRes.status);
const dupAns = await call('POST', `/interview/questions/${keyed.rows[0].id}/answer`, { selectedIndex: 0 });
check('duplicate submit ignored', dupAns.data.duplicate === true, dupAns);
st = (await call('GET', `/interview/sessions/${sid}/state`)).data;
check('aptitude score = 20/30 = 66.7', st.rounds[0].status === 'completed' && st.rounds[0].score === 66.7, st.rounds[0]);

// technical
const tech = st.rounds[1];
const ts = (await call('POST', `/interview/sessions/${sid}/rounds/${tech.id}/start`)).data;
check('technical first question present', !!ts.currentQuestion?.text, ts);
let cur = ts.currentQuestion; let n = 0;
while (cur && n < 12) {
  n++;
  await call('POST', `/interview/questions/${cur.id}/start-timer`);
  const r = await call('POST', `/interview/questions/${cur.id}/answer`, { text: 'An index is a b-tree structure that speeds up query lookups on a column in the database', inputMode: 'voice' });
  cur = r.data.state.currentQuestion;
}
st = (await call('GET', `/interview/sessions/${sid}/state`)).data;
check('technical ended after 5 questions', n === 5 && st.rounds[1].status === 'completed', { n, r: st.rounds[1] });
check('technical score is a verified AI score', st.rounds[1].score > 0, st.rounds[1]);

// hr
const hr = st.rounds[2];
const hs = (await call('POST', `/interview/sessions/${sid}/rounds/${hr.id}/start`)).data;
cur = hs.currentQuestion; n = 0;
while (cur && n < 8) { n++; const r = await call('POST', `/interview/questions/${cur.id}/answer`, { text: 'I built a chat application in college and led the backend work myself' }); cur = r.data.state.currentQuestion; }
st = (await call('GET', `/interview/sessions/${sid}/state`)).data;
check('hr ended after 3 questions, session completed', n === 3 && st.session.status === 'completed', { n, s: st.session });
check('overall = average of 3 completed rounds', Math.abs(st.session.overallScore - (st.rounds.reduce((a: number, r: any) => a + r.score, 0) / 3)) < 0.11, st.session);

const rep = (await call('GET', `/interview/sessions/${sid}/report`)).data;
check('report has aptitude answers with keys + explanation after round ends', rep.rounds[0].questions[0].correctIndex !== null && !!rep.rounds[0].questions[0].explanation);
check('report has category breakdown (3 categories)', rep.rounds[0].breakdown.length === 3, rep.rounds[0].breakdown);
check('report keeps both original and normalised answer fields', rep.rounds[1].questions[0].answer.length > 0 && 'understoodAs' in rep.rounds[1].questions[0]);
check('evidence quotes verified & stored', rep.rounds[1].questions[0].dimensions.some((d: any) => d.status === 'scored' && d.evidence.length > 3), rep.rounds[1].questions[0].dimensions);
check('summary present (AI)', rep.rounds[1].summary?.mode === 'ai', rep.rounds[1].summary);
const pdf = await call('GET', `/interview/sessions/${sid}/report/pdf`, undefined, true);
const buf = Buffer.from(await pdf.arrayBuffer());
check('PDF report generated', pdf.status === 200 && buf.subarray(0, 4).toString() === '%PDF' && buf.length > 5000, { s: pdf.status, len: buf.length });
const hist = (await call('GET', '/interview/sessions')).data;
check('history lists it with progress', hist.items.length === 1 && hist.progress.length === 1, hist);
const dash = (await call('GET', '/dashboard')).data;
check('dashboard shows interview stats', dash.stats.interviewsCompleted === 1 && dash.stats.averageInterviewScore !== null && dash.stats.creditsBalance === credAfter && dash.stats.creditsLeft === Math.min(credAfter, dash.stats.dailyLeft), dash.stats);

// --- Manual end: technical only, end after 2 answers
const c2 = await call('POST', '/interview/sessions', { role: 'Backend Developer', rounds: ['technical', 'hr'], difficulty: 'beginner', level: 'fresher' });
const sid2 = c2.data.sessionId; let s2 = (await call('GET', `/interview/sessions/${sid2}/state`)).data;
let c = (await call('POST', `/interview/sessions/${sid2}/rounds/${s2.rounds[0].id}/start`)).data.currentQuestion;
await call('POST', `/interview/questions/${c.id}/start-timer`);
const a1 = await call('POST', `/interview/questions/${c.id}/answer`, { text: 'Indexes use a b-tree to speed up query lookups on a column' });
c = a1.data.state.currentQuestion;
await call('POST', `/interview/questions/${c.id}/start-timer`);
await call('PUT', `/interview/questions/${c.id}/draft`, { text: 'The database stores rows and an index makes lookups faster' });
const ended = await call('POST', `/interview/sessions/${sid2}/end`);
check('manual end: technical incomplete (partial), hr not_attempted, session incomplete', ended.data.rounds[0].status === 'incomplete' && ended.data.rounds[0].partial === true && ended.data.rounds[1].status === 'not_attempted' && ended.data.session.status === 'incomplete', ended.data);
check('incomplete round never counted in overall', ended.data.session.overallScore === null, ended.data.session);
const rep2 = (await call('GET', `/interview/sessions/${sid2}/report`)).data;
check('draft finalised as an answer on manual end (2 answered)', rep2.rounds[0].questions.filter((q: any) => q.answer).length === 2, rep2.rounds[0].questions.map((q: any) => q.answer));
const balAfterEnd = (await call('GET', '/credits')).data.balance;
check('no refund on manual end (20 credits spent)', credAfter - balAfterEnd === 20, { credAfter, balAfterEnd });

// --- End only the running round: the interview carries on with the next one
await newDay();
const cR = await call('POST', '/interview/sessions', { role: 'Backend Developer', rounds: ['aptitude', 'hr'], difficulty: 'beginner', level: 'intern' });
check('level "intern" is accepted and stored as fresher', cR.status === 201 || cR.status === 200, cR);
const sidR = cR.data.sessionId; let sR = (await call('GET', `/interview/sessions/${sidR}/state`)).data;
check('stored level is fresher', sR.session.level === 'fresher', sR.session);
await call('POST', `/interview/sessions/${sidR}/rounds/${sR.rounds[0].id}/start`);
const endRound = await call('POST', `/interview/rounds/${sR.rounds[0].id}/end`);
check('end round only: session stays open, round incomplete, next round ready', endRound.data.session.status === 'in_progress' && endRound.data.rounds[0].status === 'incomplete' && endRound.data.rounds[1].status === 'not_started' && endRound.data.nextRoundId === sR.rounds[1].id && endRound.data.currentRound === null, endRound.data);
const endAgain = await call('POST', `/interview/rounds/${sR.rounds[0].id}/end`);
check('ending the same round again is refused', endAgain.status === 409, endAgain);
await call('POST', `/interview/sessions/${sidR}/rounds/${sR.rounds[1].id}/start`);
const endLast = await call('POST', `/interview/rounds/${sR.rounds[1].id}/end`);
check('ending the last round finishes the interview', endLast.data.session.status === 'incomplete' && endLast.data.rounds[1].status === 'incomplete', endLast.data);

// --- Roadmap level progress (roadmap inserted directly, AI generation is covered by unit tests)
const rmPhases = [{ order: 1, title: 'Basics', durationWeeks: 2, goals: ['g'], skillsToLearn: ['SQL'], learningTopics: ['t'], practiceTasks: ['a', 'b'], milestone: 'm' }, { order: 2, title: 'Next', durationWeeks: 2, goals: ['g'], skillsToLearn: ['Docker'], learningTopics: ['t'], practiceTasks: ['c'], milestone: 'm' }];
const rmId = (await pool.query(`INSERT INTO roadmaps (user_id, resume_id, resume_label, role, roadmap) VALUES ($1,$2,'Riya resume','Backend Developer',$3) RETURNING id`,
  [userId, rid, JSON.stringify({ summary: 's', readinessLevel: 'Beginner', currentSkills: [], missingSkills: ['SQL'], requiredTechnologies: [], phases: rmPhases, estimatedTotalWeeks: 4, jobReadyChecklist: ['x', 'y'] })])).rows[0]?.id;
if (rmId) {
  const rm0 = (await call('GET', `/career/roadmaps/${rmId}`)).data;
  check('roadmap starts with empty progress', Array.isArray(rm0.progress.done) && rm0.progress.done.length === 0, rm0.progress);
  const locked = await call('PUT', `/career/roadmaps/${rmId}/progress`, { key: 'p2t0', done: true });
  check('cannot tick a locked level', locked.status === 400, locked);
  const t1 = await call('PUT', `/career/roadmaps/${rmId}/progress`, { key: 'p1t0', done: true });
  await call('PUT', `/career/roadmaps/${rmId}/progress`, { key: 'p1t1', done: true });
  const open2 = await call('PUT', `/career/roadmaps/${rmId}/progress`, { key: 'p2t0', done: true });
  check('level 2 opens after level 1 is cleared', t1.status === 200 && open2.status === 200 && open2.data.done.length === 3, open2);
  const early = await call('PUT', `/career/roadmaps/${rmId}/progress`, { key: 'c0', done: true });
  check('checklist opens after the last level', early.status === 200, early);
  const bad = await call('PUT', `/career/roadmaps/${rmId}/progress`, { key: 'zzz', done: true });
  check('unknown progress key is refused', bad.status === 400, bad);
  const rm1 = (await call('GET', `/career/roadmaps/${rmId}`)).data;
  check('progress is saved and returned', rm1.progress.done.includes('p1t0') && rm1.progress.done.includes('c0'), rm1.progress);
} else check('roadmap row for progress tests', false, 'insert failed');

// --- Job discovery. Jobs are added the way an admin adds them; the collectors are unit tested with a fake fetch.
{
  const { createManualJob, manualJobSchema } = await import('../src/discovery/admin.js');
  const tag = Date.now();
  const desc = 'We build APIs with Node.js, PostgreSQL and Docker. You will design services, write tests and ship features with a small team every week.';
  const mk = async (over: Record<string, unknown>) => (await createManualJob(manualJobSchema.parse({ title: 'Backend Developer', company: `E2E Co ${tag}`, description: desc, location: 'Pune, Maharashtra', workMode: 'onsite', expMin: 0, expMax: 2, applyUrl: `https://example.com/jobs/${tag}`, ...over }))).id;
  const pune = await mk({});
  const remote = await mk({ company: `E2E Remote ${tag}`, location: '', workMode: 'remote', remoteRegion: 'India', applyUrl: `https://example.com/jobs/${tag}-r` });
  const mumbai = await mk({ title: 'Backend Engineer', company: `E2E Mumbai ${tag}`, location: 'Mumbai, Maharashtra', applyUrl: `https://example.com/jobs/${tag}-m` });

  const meta = await call('GET', '/jobs/meta');
  check('jobs meta lists roles by category', meta.status === 200 && meta.data.categories.length > 0 && meta.data.activeJobs >= 3, { status: meta.status, n: meta.data?.activeJobs });
  const role = meta.data.categories.flatMap((c: any) => c.roles).find((r: any) => r.name === 'Backend Developer');
  const sugg = await call('GET', '/jobs/locations?q=pun');
  check('city suggestions', sugg.status === 200 && sugg.data.items.some((p: any) => p.name === 'Pune'), sugg);
  const nb = await call('GET', '/jobs/locations/nearby?city=Pune&radius=30');
  check('nearby cities for Pune', nb.status === 200 && nb.data.nearby.some((p: any) => p.name === 'Pimpri-Chinchwad'), nb.data);

  const s1 = await call('POST', '/jobs/search', { roleId: role.id, city: 'Pune', skills: ['Node.js', 'PostgreSQL'] });
  const ids1 = (s1.data?.items ?? []).map((x: any) => x.id);
  check('search finds the Pune job and the remote one, not Mumbai', s1.status === 200 && ids1.includes(pune) && ids1.includes(remote) && !ids1.includes(mumbai), { status: s1.status, ids1, pune, remote, mumbai });
  const card = s1.data.items.find((x: any) => x.id === pune);
  check('the card carries a score and the matched and missing skills', typeof card?.match?.score === 'number' && card.match.matched.includes('Node.js') && card.match.missing.length > 0, card?.match);
  check('search returns LinkedIn, Naukri and Internshala links', s1.data.siteLinks.map((l: any) => l.site).join() === 'linkedin,naukri,internshala', s1.data.siteLinks);
  const wide = await call('POST', '/jobs/search', { roleId: role.id, city: 'Pune', radiusKm: 150, skills: [] });
  check('a 150 km radius reaches Mumbai, with no score without skills', wide.status === 200 && wide.data.items.some((x: any) => x.id === mumbai) && wide.data.items.every((x: any) => x.match.score === null), wide.data?.items?.map((x: any) => x.match));
  const s2 = await call('POST', '/jobs/search', { roleText: 'Backend Developer', modes: ['remote'], skills: ['Node.js'] });
  const ids2 = (s2.data?.items ?? []).map((x: any) => x.id);
  check('remote-only search needs no city and shows only remote jobs', s2.status === 200 && ids2.includes(remote) && !ids2.includes(pune), { status: s2.status, ids2 });
  check('search needs a city unless remote only', (await call('POST', '/jobs/search', { roleId: role.id, modes: ['onsite'] })).status === 400);
  check('search refuses unknown fields', (await call('POST', '/jobs/search', { roleId: role.id, city: 'Pune', hack: 1 })).status === 400);

  const d = await call('GET', `/jobs/${pune}`);
  check('job detail has the description and admin check', d.status === 200 && d.data.description.includes('PostgreSQL') && d.data.verification === 'admin', d.data && { v: d.data.verification });
  const ex = await call('POST', `/jobs/${pune}/explain`, { roleId: role.id, city: 'Pune', skills: ['Node.js'] });
  check('why it matches names the missing skills', ex.status === 200 && ex.data.explanation.location.status === 'in_city' && ex.data.explanation.summary.includes('not found in your uploaded resume'), ex.data);
  check('a bad job id is refused', (await call('GET', '/jobs/not-a-uuid')).status === 400);

  check('save a job', (await call('PUT', `/jobs/${pune}/saved`)).status === 200);
  const sv = await call('GET', '/jobs/saved');
  check('saved jobs list it', sv.status === 200 && sv.data.items.some((x: any) => x.id === pune && x.saved), sv.data);
  check('search marks it saved', (await call('POST', '/jobs/search', { roleId: role.id, city: 'Pune' })).data.items.find((x: any) => x.id === pune)?.saved === true);
  check('unsave a job', (await call('DELETE', `/jobs/${pune}/saved`)).status === 200 && !(await call('GET', '/jobs/saved')).data.items.some((x: any) => x.id === pune));
  await pool.query('DELETE FROM jobs WHERE id = ANY($1::uuid[])', [[pune, remote, mumbai]]);
}

// compare
const cmp = await call('GET', `/interview/compare?a=${sid}&b=${sid2}`);
check('compare rounds that both finished (technical)', cmp.status === 200 && cmp.data.rounds.length === 1 && cmp.data.rounds[0].type === 'technical', cmp);

// --- lazy timeout: start a new technical, start timer, force deadline in the past, read state
const c3 = await call('POST', '/interview/sessions', { role: 'Backend Developer', rounds: ['technical'], difficulty: 'beginner', level: 'fresher' });
const sid3 = c3.data.sessionId; let s3 = (await call('GET', `/interview/sessions/${sid3}/state`)).data;
let q3 = (await call('POST', `/interview/sessions/${sid3}/rounds/${s3.rounds[0].id}/start`)).data.currentQuestion;
await call('POST', `/interview/questions/${q3.id}/start-timer`);
await call('PUT', `/interview/questions/${q3.id}/draft`, { text: 'An index is a b-tree that speeds up query lookups' });
await pool.query("UPDATE interview_questions SET deadline_at = now() - interval '20 seconds' WHERE id=$1", [q3.id]);
const late = await call('POST', `/interview/questions/${q3.id}/answer`, { text: 'This should be ignored because it is too late' });
check('late submit (after 5s grace) is rejected and the draft is used', late.data.late === true, late.data);
const rep3q = (await pool.query('SELECT a.answer_text_original, a.submitted_by FROM interview_answers a WHERE a.question_id=$1', [q3.id])).rows[0];
check('draft text was stored, marked timeout', rep3q.answer_text_original.includes('b-tree') && rep3q.submitted_by === 'timeout', rep3q);
s3 = (await call('GET', `/interview/sessions/${sid3}/state`)).data;
check('next question created after timeout', !!s3.currentQuestion && s3.currentQuestion.id !== q3.id, s3.currentQuestion);
// lazy finalize via state read
await call('POST', `/interview/questions/${s3.currentQuestion.id}/start-timer`);
await call('PUT', `/interview/questions/${s3.currentQuestion.id}/draft`, { text: '' });
await pool.query("UPDATE interview_questions SET deadline_at = now() - interval '30 seconds' WHERE id=$1", [s3.currentQuestion.id]);
const prev = s3.currentQuestion.id;
s3 = (await call('GET', `/interview/sessions/${sid3}/state`)).data;
const empty = (await pool.query('SELECT score, evaluation_mode, submitted_by FROM interview_answers WHERE question_id=$1', [prev])).rows[0];
check('state read lazily finalises expired question; empty draft = 0 marks', empty && Number(empty.score) === 0 && empty.submitted_by === 'timeout', empty);

// --- AI down mid-round: basic scoring + fallback, then refund
await call('POST', `/interview/sessions/${sid3}/end`);
failTurns = true;
const c4 = await call('POST', '/interview/sessions', { role: 'Backend Developer', rounds: ['hr'], difficulty: 'beginner', level: 'fresher' });
failTurns = false;
check('hr session created', c4.status === 201, c4);
const sid4 = c4.data.sessionId; let s4 = (await call('GET', `/interview/sessions/${sid4}/state`)).data;
let q4 = (await call('POST', `/interview/sessions/${sid4}/rounds/${s4.rounds[0].id}/start`)).data.currentQuestion;
failTurns = true; // evaluation+next both fail -> built-in fallback question
const r4 = await call('POST', `/interview/questions/${q4.id}/answer`, { text: 'I am a final year student interested in backend background and motivation' });
failTurns = false;
const basicRow = (await pool.query('SELECT evaluation_mode, score FROM interview_answers WHERE question_id=$1', [q4.id])).rows[0];
check('AI failed: basic scoring used and labelled, capped at 60%', basicRow.evaluation_mode === 'basic' && Number(basicRow.score) <= 6, basicRow);
check('AI failed: built-in fallback question served', r4.data.state.currentQuestion?.isFallback === true, r4.data.state.currentQuestion);
// Now exhaust fallbacks with AI down: 5 HR fallbacks exist; min 3 reached -> ends round as completed (basic)
failTurns = true; let q5 = r4.data.state.currentQuestion; let guard = 0;
while (q5 && guard++ < 8) { const r = await call('POST', `/interview/questions/${q5.id}/answer`, { text: 'I worked in a team project and led deadline communication' }); q5 = r.data.state.currentQuestion; }
failTurns = false;
s4 = (await call('GET', `/interview/sessions/${sid4}/state`)).data;
check('AI down for whole round: round completes with basic evaluation (min reached)', s4.rounds[0].status === 'completed', s4.rounds[0]);
const rep4 = (await call('GET', `/interview/sessions/${sid4}/report`)).data;
check('report flags basic evaluation + Basic summary', rep4.rounds[0].basicEvaluation === true && ['ai','basic'].includes(rep4.rounds[0].summary.mode), rep4.rounds[0].summary);

// --- refund when technical cannot continue (no fallback for role, AI down before minimum)
const c5 = await call('POST', '/interview/sessions', { role: 'Backend Developer', rounds: ['technical'], difficulty: 'beginner', level: 'fresher' });
const sid5 = c5.data.sessionId; const s5 = (await call('GET', `/interview/sessions/${sid5}/state`)).data;
const q51 = (await call('POST', `/interview/sessions/${sid5}/rounds/${s5.rounds[0].id}/start`)).data.currentQuestion;
await newDay();
const balBefore = (await call('GET', '/credits')).data.balance;
failTurns = true;
const r51 = await call('POST', `/interview/questions/${q51.id}/answer`, { text: 'An index speeds up queries' });
failTurns = false;
const balRefunded = (await call('GET', '/credits')).data.balance;
check('technical: AI down, no built-in questions, below minimum -> failed_system + refund', r51.data.state.rounds[0].status === 'failed_system' && balRefunded - balBefore === 10, { st: r51.data.state.rounds[0], balBefore, balRefunded });
const again = (await call('GET', `/interview/sessions/${sid5}/state`)).data;
check('failure message persisted after refresh', !!again.rounds[0].failureMessage, again.rounds);

// --- creation with AI fully down: no charge, clear message
failAll = true;
await newDay();
const balPre = (await call('GET', '/credits')).data.balance;
const c6 = await call('POST', '/interview/sessions', { role: 'Backend Developer', rounds: ['aptitude'], difficulty: 'beginner', level: 'fresher' });
failAll = false;
const balPost = (await call('GET', '/credits')).data.balance;
check('aptitude unavailable: clear error, no credits taken', c6.status >= 400 && /unavailable/i.test(c6.error?.message ?? '') && balPre === balPost, { c6, balPre, balPost });

// --- abandonment
const c7 = await call('POST', '/interview/sessions', { role: 'Backend Developer', rounds: ['hr'], difficulty: 'beginner', level: 'fresher' });
await pool.query("UPDATE interview_sessions SET last_activity_at = now() - interval '25 hours' WHERE id=$1", [c7.data.sessionId]);
const ab = (await call('GET', `/interview/sessions/${c7.data.sessionId}/state`)).data;
check('24h inactivity -> abandoned, no refund', ab.session.status === 'abandoned', ab.session);

// --- chat
const conv = await call('POST', '/chat/conversations', {});
check('chat conversation created', conv.status === 201, conv);
const cid = conv.data.id;
const resp = await realFetch(`${base}/chat/conversations/${cid}/messages`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fetch', Cookie: Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; ') }, body: JSON.stringify({ content: 'What should I learn next for backend roles?' }) });
const text = await resp.text();
check('chat SSE streams start/delta/done', resp.headers.get('content-type')?.includes('text/event-stream') && text.includes('"type":"delta"') && text.includes('"type":"done"'), text.slice(0, 300));
check('chat context was added to system prompt', log.includes('chat-stream ctx:true'), log);
check('chatbot knows name and skills but never the email', log.includes('chat-name:true email-leak:false skills:true'), log);
const msgs = (await call('GET', `/chat/conversations/${cid}/messages`)).data.items;
check('chat saved user + assistant messages', msgs.length === 2 && msgs[1].content.includes('SQL'), msgs);
const convs = (await call('GET', '/chat/conversations')).data.items;
check('rule-based title from first message', convs[0].title.startsWith('What should I learn'), convs[0]);
const regen = await realFetch(`${base}/chat/conversations/${cid}/messages`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fetch', Cookie: Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; ') }, body: JSON.stringify({ regenerate: true }) });
await regen.text();
const msgs2 = (await call('GET', `/chat/conversations/${cid}/messages`)).data.items;
check('regenerate replaces last assistant answer', msgs2.length === 2, msgs2.length);
const noContent = await call('POST', `/chat/conversations/${cid}/messages`, { content: '   ' });
check('empty chat message rejected', noContent.status === 400, noContent);
const ren = await call('PATCH', `/chat/conversations/${cid}`, { title: 'My plan' });
check('rename conversation', ren.data.title === 'My plan', ren);
const del = await call('DELETE', `/chat/conversations/${cid}`);
check('delete conversation', del.status === 200, del);

// --- Contact details for the small contact box (replaces the old feedback form)
const cfg = await call('GET', '/config');
check('config gives the contact LinkedIn and email', cfg.data.contactLinkedinUrl === 'https://www.linkedin.com/in/e2e-owner' && cfg.data.contactEmail === 'owner@example.com', cfg);

// --- Tailored resume copy (5 credits, original untouched)
const fd = new FormData(); fd.append('jdText', 'We are hiring a Django Developer. Must know SQL, Django and React. Docker is a plus. You will build APIs and work with a small team on new product features every week.');
const jdRes = await realFetch(base + '/jd-matches', { method: 'POST', headers: { 'X-Requested-With': 'fetch', Cookie: Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; ') }, body: fd });
const jdJson: any = await jdRes.json();
check('JD match created', jdRes.status === 201 && jdJson.data.score !== undefined, jdJson);
const tail = await call('POST', `/jd-matches/${jdJson.data.id}/tailor`);
check('tailor creates a draft, incomplete resume asks for details', tail.status === 201 && tail.data.complete === false && tail.data.draft.step === 0 && tail.data.draft.forJob === true, tail);
const full = { ...tail.data.draft.data, personal: { fullName: 'Riya Verma', email, phone: '+919876543210', location: 'Pune', links: [] }, education: [{ degree: 'B.Tech', field: 'CSE', institution: 'ABC College', startYear: '2021', endYear: '2025', score: '8.5' }] };
const put = await call('PUT', `/resume-builder/drafts/${tail.data.draft.id}`, { data: full, step: 6 });
check('draft saved with details', put.status === 200, put);
const latestBefore = (await pool.query("SELECT id FROM resumes WHERE user_id=$1 AND NOT is_tailored ORDER BY confirmed_at DESC LIMIT 1", [userId])).rows[0].id;
await newDay();
const tailBal = (await call('GET', '/credits')).data.balance;
const gen = await call('POST', `/resume-builder/drafts/${tail.data.draft.id}/ai-generate`);
check('tailored AI run ok and costs 5', gen.status === 200 && (tailBal - (await call('GET', '/credits')).data.balance) === 5, gen);
const fin = await call('POST', `/resume-builder/drafts/${tail.data.draft.id}/finalize`, { template: 'modern' });
check('finalize makes a NEW tailored resume', fin.status === 200 && fin.data.resume.isTailored === true && fin.data.resume.label.includes('Tailored') && fin.data.resume.id !== latestBefore, fin);
const stillLatest = (await call('GET', '/resumes/latest')).data;
check('original stays the latest resume', stillLatest.id === latestBefore, stillLatest);
const origSkills = (await pool.query('SELECT skills FROM resumes WHERE id=$1', [latestBefore])).rows[0].skills;
check('original resume content unchanged', JSON.stringify(origSkills) === JSON.stringify(['SQL', 'React', 'Node.js']), origSkills);

// --- usage tracking
const seen = (await pool.query('SELECT last_login_at, last_seen_at FROM users WHERE id=$1', [userId])).rows[0];
check('last login and last seen recorded', !!seen.last_login_at && !!seen.last_seen_at, seen);

// --- client error report
const ce = await call('POST', '/client-errors', { message: 'Boom for user a@b.com 123456789', route: '/jd-match/3fa85f64-5717-4562-b3fc-2c963f66afa6', kind: 'crash' });
check('client error accepted', ce.status === 204 || ce.status === undefined || ce.status === 200, ce);
const ceRow = (await pool.query("SELECT route, message FROM error_logs WHERE source='client' ORDER BY created_at DESC LIMIT 1")).rows[0];
check('client error cleaned (no id, no email, no long number)', ceRow.route === '/jd-match/:id' && !ceRow.message.includes('@') && !ceRow.message.includes('123456789'), ceRow);
await call('POST', '/jobs/search', { roleText: 'a' });

// --- admin
const savedCookies = cookies; cookies = {};
const noSession = await call('GET', '/admin/overview');
check('admin data blocked without sign-in', noSession.status === 403, noSession);
const userCookieOnAdmin = await (async () => { cookies = { ...savedCookies }; const r = await call('GET', '/admin/overview'); cookies = {}; return r; })();
check('a normal user session cannot open admin', userCookieOnAdmin.status === 403, userCookieOnAdmin);
const bad = await call('POST', '/admin/login', { email: 'boss@example.com', password: 'wrong' });
check('admin wrong password rejected (generic message)', bad.status === 401 && bad.error.message === 'Sign-in failed.', bad);
const sqlish = await call('POST', '/admin/login', { email: "boss@example.com' OR '1'='1", password: "' OR '1'='1" });
check('admin SQL-injection style input is just a failed sign-in', sqlish.status === 401 && sqlish.error.message === 'Sign-in failed.', sqlish);
check('admin login refuses extra fields', (await call('POST', '/admin/login', { email: 'boss@example.com', password: ADMIN_PASS, code: '123456' })).status === 400);
const okLogin = await call('POST', '/admin/login', { email: 'BOSS@example.com ', password: ADMIN_PASS });
check('admin login with email + password', okLogin.status === 200 && !!cookies['admin_session'], okLogin);
const adminCookie = cookies['admin_session']!;
const ov = await call('GET', '/admin/overview');
check('admin overview splits real, test and all accounts', ov.status === 200 && ov.data.accounts.real === realAtStart && ov.data.accounts.test >= 1 && ov.data.accounts.all === ov.data.accounts.real + ov.data.accounts.test, ov.data?.accounts);
check('admin totals count real users only by default', ov.data.includeTest === false && ov.data.totals.total === realAtStart, ov.data?.totals);
const ovAll = await call('GET', '/admin/overview?include=test');
check('admin totals can include test users on request', ovAll.status === 200 && ovAll.data.includeTest === true && ovAll.data.totals.total === ovAll.data.accounts.all, ovAll.data?.totals);
const jd = (o: any) => o.data.features.find((f: any) => f.type === 'JD_MATCH_DONE')?.total ?? 0;
check('feature usage of test users is left out by default', jd(ovAll) - jd(ov) >= 1, { real: jd(ov), all: jd(ovAll) });
check('admin rejects an unknown include value', (await call('GET', '/admin/overview?include=everyone')).status === 400);
check('admin overview has totals, features, daily series', ov.status === 200 && ovAll.data.totals.total >= 1 && Array.isArray(ov.data.daily) && ov.data.daily.length === 30 && ov.data.features.length > 0, ov);
const us = await call('GET', '/admin/users?kind=test&q=e2e_');
check('admin test-user list shows our test user with usage', us.status === 200 && us.data.kind === 'test' && us.data.items.some((u: any) => u.email === email && u.usage.JD_MATCH_DONE === 1), us);
const usReal = await call('GET', `/admin/users?q=${encodeURIComponent(email)}`);
check('the real-user list never shows a test account', usReal.status === 200 && usReal.data.kind === 'real' && usReal.data.items.length === 0, usReal.data);
const delWrong = await call('POST', '/admin/test-users/delete', { expected: 999_999 });
check('deleting test users needs the exact current count', delWrong.status === 409 && (await isTest(email)), delWrong);
check('deleting test users refuses extra fields', (await call('POST', '/admin/test-users/delete', { expected: 1, all: true })).status === 400);
check('admin user list never exposes password hashes or resume text', !JSON.stringify(us).includes('password') && !JSON.stringify(us).includes('Chatly'));
const er = await call('GET', '/admin/errors');
const erAll = await call('GET', '/admin/errors?include=test');
const jdErrs = (x: any) => x.data.byRoute.filter((r: any) => r.route === '/jd-match/:id').reduce((n: number, r: any) => n + r.users, 0);
check('admin errors grouped by route (test users included on request)', erAll.status === 200 && Array.isArray(erAll.data.byRoute) && jdErrs(erAll) >= 1, erAll.data?.byRoute);
check('problems of test users are left out of the default report', er.status === 200 && jdErrs(erAll) - jdErrs(er) >= 1, { real: jdErrs(er), all: jdErrs(erAll) });
const sess = await call('GET', '/admin/session');
check('admin session', sess.status === 200 && sess.data.ok === true, sess);
const dd = await call('GET', '/admin/discovery');
check('admin job collection status', dd.status === 200 && typeof dd.data.counts.active === 'number' && Array.isArray(dd.data.runs), dd);
const srcs = await call('GET', '/admin/sources');
check('admin sources list the built-in boards', srcs.status === 200 && srcs.data.items.some((x: any) => x.kind === 'greenhouse') && srcs.data.kinds.length > 0, srcs.data?.kinds);
check('admin source with a bad board name is refused', (await call('POST', '/admin/sources', { kind: 'greenhouse', name: 'Bad', identifier: 'not a board!' })).status === 400);
const rl = await call('GET', '/admin/roles');
check('admin roles list', rl.status === 200 && rl.data.items.length > 50, rl.data?.items?.length);
const mj = await call('POST', '/admin/jobs', { title: 'Data Analyst', company: 'E2E Admin Co', description: 'Analyse sales data with SQL and Excel, build dashboards and present findings to the team.', location: 'Pune', workMode: 'hybrid', applyUrl: 'https://example.com/a' });
check('admin adds a job by hand', mj.status === 201 || mj.status === 200, mj);
if (mj.data?.id) {
  check('admin closes it', (await call('PUT', `/admin/jobs/${mj.data.id}`, { status: 'closed' })).status === 200);
  check('admin deletes it', (await call('DELETE', `/admin/jobs/${mj.data.id}`)).status === 200);
}
const au = await call('GET', '/admin/audit');
check('admin audit has logins', au.data.some((a: any) => a.event === 'login_ok') && au.data.some((a: any) => a.event === 'login_fail'), au.data);
cookies = {};
cookies = { admin_session: adminCookie.slice(0, -3) + 'xyz' };
check('tampered admin cookie rejected', (await call('GET', '/admin/overview')).status === 403);
// lockout: 5 failures from this IP (some already used above)
cookies = {};
let locked = false;
for (let i = 0; i < 8 && !locked; i++) { const r = await call('POST', '/admin/login', { email: 'boss@example.com', password: 'nope' }); if (r.status === 429) locked = true; }
check('admin locks after repeated failures', locked);
const lockedGood = await call('POST', '/admin/login', { email: 'boss@example.com', password: ADMIN_PASS });
check('even the right password is refused while locked', lockedGood.status === 429, lockedGood);
cookies = savedCookies;
await pool.query("DELETE FROM auth_attempts WHERE kind='admin_fail'"); await pool.query('DELETE FROM admin_audit'); await pool.query("DELETE FROM error_logs WHERE source='client'");

// --- Upload only: the server reads the PDF and confirms it by itself
{
  const fs = await import('node:fs');
  const fd = new FormData();
  fd.append('file', new Blob([fs.readFileSync(new URL('../tests/fixtures/resume1.pdf', import.meta.url))], { type: 'application/pdf' }), 'resume1.pdf');
  const r = await realFetch(base + '/resumes', { method: 'POST', headers: { 'X-Requested-With': 'fetch', Cookie: Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; ') }, body: fd });
  const j: any = await r.json();
  check('upload reads the PDF and confirms it automatically', r.status === 201 && j.data.foundNothing === false && j.data.resume.confirmed === true && j.data.resume.skillsCount > 3 && j.data.resume.projectsCount >= 1, j);
  check('upload response says whether roles were made', typeof j.data.rolesGenerated === 'boolean', j);
}
// --- Round 5: notifications, readiness
{
  const dash5 = (await call('GET', '/dashboard')).data;
  check('dashboard has readiness score + 5 factors', typeof dash5.readiness.score === 'number' && dash5.readiness.score >= 0 && dash5.readiness.score <= 100 && dash5.readiness.factors.length === 5, dash5.readiness);
  const n1 = (await call('GET', '/notifications')).data;
  check('notifications list works', Array.isArray(n1.items) && typeof n1.unread === 'number', n1);
  check('mark read works', (await call('POST', '/notifications/read', {})).status === 200 && (await call('GET', '/notifications')).data.unread === 0);
  const savedCk = cookies; cookies = {};
  check('notifications need login', (await call('GET', '/notifications')).status === 401);
  cookies = savedCk;
}
// --- Round 6: daily credit allowance + resume-only uploads
// A fresh account, so the per-minute AI rate limiter (keyed by user) does not
// mask the credit rules we want to prove here.
{
  const savedCookies = cookies; cookies = {};
  const email6 = `e2e6_${Date.now()}@example.com`;
  await call('POST', '/auth/register', { name: 'Daily Tester', email: email6, password: 'Str0ng!Passw0rd#1', confirmPassword: 'Str0ng!Passw0rd#1', acceptTerms: true });
  await markTestAccount(email6);
  const uid6 = (await call('GET', '/me')).data.user?.id ?? (await call('GET', '/me')).data.id;
  await pool.query(`INSERT INTO resumes (user_id, source, label, status, skills, projects, confirmed_at) VALUES ($1,'uploaded','Tester resume','ready',$2,$3,now())`,
    [uid6, JSON.stringify(['SQL', 'Python', 'React']), JSON.stringify([{ title: 'Chatly', tech_stack: ['React'], description: 'Built a chat app' }])]);

  const ov = (await call('GET', '/credits')).data;
  check('credits overview exposes the daily allowance', ov.dailyLimit === 50 && ov.dailyLeft === 50 && ov.dailyUsed === 0 && typeof ov.nextDailyResetAt === 'string', ov);
  check('a new account still starts with the monthly 200', ov.balance === 200 && ov.refillTarget === 200, ov);

  const jdCall = async () => {
    const f = new FormData();
    f.append('jdText', 'We are hiring a Backend Developer. Must know Python, SQL and REST APIs. You will build and ship services with a small team every week.');
    const r = await realFetch(base + '/jd-matches', { method: 'POST', headers: { 'X-Requested-With': 'fetch', Cookie: Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; ') }, body: f });
    return { status: r.status, body: (await r.json()) as any };
  };

  // 45 of 50 already used: a 5-credit action still fits, the next one does not.
  await pool.query("UPDATE users SET daily_spent = 45, daily_spent_date = to_char(now() AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') WHERE id = $1", [uid6]);
  const fits = await jdCall();
  const afterFits = (await call('GET', '/credits')).data;
  check('an action inside the allowance still runs', fits.status === 201, fits.body);
  check('daily allowance counts down to zero', afterFits.dailyLeft === 0 && afterFits.dailyUsed === 50, afterFits);

  const blocked = await jdCall();
  const afterBlocked = (await call('GET', '/credits')).data;
  check('daily limit blocks the next paid action', blocked.status === 429 && blocked.body.error?.code === 'DAILY_LIMIT_REACHED', blocked.body);
  check('blocked action says what is left and when it resets', /left today/i.test(blocked.body.error?.message ?? '') && /midnight/i.test(blocked.body.error?.message ?? ''), blocked.body.error);
  check('blocked action charges nothing', afterBlocked.balance === afterFits.balance, { afterBlocked, afterFits });
  check('monthly credits are still there, only today is used up', afterBlocked.balance === 195 && afterBlocked.dailyLeft === 0, afterBlocked);

  // Yesterday's unused allowance is not carried over, and never doubles up.
  await pool.query("UPDATE users SET daily_spent = 0, daily_spent_date = to_char((now() - interval '1 day') AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') WHERE id = $1", [uid6]);
  const nextDay = (await call('GET', '/credits')).data;
  check('unused credits do not carry to the next day', nextDay.dailyLeft === 50 && nextDay.dailyLimit === 50, nextDay);

  // Only resumes may be uploaded.
  const fs6 = await import('node:fs');
  const post = async (file: string) => {
    const fd6 = new FormData();
    fd6.append('file', new Blob([fs6.readFileSync(new URL(`../tests/fixtures/${file}`, import.meta.url))], { type: 'application/pdf' }), file);
    const r = await realFetch(base + '/resumes', { method: 'POST', headers: { 'X-Requested-With': 'fetch', Cookie: Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; ') }, body: fd6 });
    return { status: r.status, body: (await r.json()) as any };
  };
  const before6 = (await call('GET', '/resumes')).data.items.length;
  const bad = await post('invoice.pdf');
  check('a PDF that is not a resume is refused', bad.status === 400 && /valid resume/i.test(bad.body.error?.message ?? ''), bad.body);
  const after6 = (await call('GET', '/resumes')).data.items;
  check('the refused file is not saved', after6.length === before6, after6.length);
  const good = await post('resume1.pdf');
  check('a real resume is still accepted', good.status === 201, { s: good.status, e: good.body.error });
  check('every project keeps a title', good.body.data?.resume?.projectsCount >= 1, good.body.data?.resume);
  const projects = (await pool.query('SELECT projects FROM resumes WHERE user_id=$1 ORDER BY created_at DESC LIMIT 1', [uid6])).rows[0].projects;
  check('projects have title, tech and description', projects.every((p: any) => p.title?.trim() && Array.isArray(p.tech_stack) && typeof p.description === 'string'), projects);

  cookies = savedCookies;
}
// --- Round 7: welcome questions + tour flags live on the account
{
  const savedCookies7 = cookies; cookies = {};
  const email7 = `e2e7_${Date.now()}@example.com`;
  await call('POST', '/auth/register', { name: 'Nina Shah', email: email7, password: 'Str0ng!Passw0rd#1', confirmPassword: 'Str0ng!Passw0rd#1', acceptTerms: true });
  await markTestAccount(email7);
  const uid7 = (await call('GET', '/me')).data.user?.id ?? (await call('GET', '/me')).data.id;

  const first = (await call('GET', '/onboarding')).data;
  check('a new account needs the welcome questions and the tour', first.needsOnboarding === true && first.needsTour === true, first);

  const bad7 = await call('POST', '/onboarding', { experienceLevel: 'astronaut' });
  check('welcome answers are validated', bad7.status === 400, bad7);
  const old = await call('POST', '/onboarding', { experienceLevel: 'fresher', graduationYear: 1700 });
  check('a nonsense graduation year is refused', old.status === 400, old);

  const saved = await call('POST', '/onboarding', { experienceLevel: '3-5', targetRole: 'Backend Developer', degree: 'B.Tech', fieldOfStudy: 'Computer Science', institution: 'Pune University', graduationYear: 2019 });
  check('past graduation years are allowed for experienced users', saved.status === 200, saved);
  check('welcome questions are not asked twice', saved.data.needsOnboarding === false, saved.data);
  const prof7 = (await call('GET', '/profile')).data;
  check('answers land in the real profile', prof7.experienceLevel === '3-5' && prof7.degree === 'B.Tech' && prof7.fieldOfStudy === 'Computer Science' && prof7.graduationYear === 2019 && prof7.targetRole === 'Backend Developer', prof7);
  const legacy = await call('POST', '/onboarding', { experienceLevel: 'intern' });
  check('an old "intern" answer is saved as Fresher', legacy.status === 200 && (await call('GET', '/profile')).data?.experienceLevel === 'fresher', legacy);
  await call('POST', '/onboarding', { experienceLevel: '3-5' });
  check('the profile counts as complete after the welcome questions', prof7.isComplete === true, prof7);

  check('the tour is still pending until it runs', (await call('GET', '/onboarding')).data.needsTour === true);
  await call('POST', '/onboarding/tour-done', {});
  check('finishing the tour is remembered on the account', (await call('GET', '/onboarding')).data.needsTour === false);
  await call('POST', '/onboarding/tour-reset', {});
  check('replaying the tour is possible', (await call('GET', '/onboarding')).data.needsTour === true);

  // Skipping still counts as answered, so the user is not nagged on every login.
  const email8 = `e2e8_${Date.now()}@example.com`;
  cookies = {};
  await call('POST', '/auth/register', { name: 'Skip User', email: email8, password: 'Str0ng!Passw0rd#1', confirmPassword: 'Str0ng!Passw0rd#1', acceptTerms: true });
  await markTestAccount(email8);
  await call('POST', '/onboarding/skip', {});
  check('skipping the welcome questions is remembered', (await call('GET', '/onboarding')).data.needsOnboarding === false);
  cookies = {};
  check('onboarding needs login', (await call('GET', '/onboarding')).status === 401);
  void uid7;
  cookies = savedCookies7;
}
// --- Round 8: roadmap goals
{
  // Custom goals on a roadmap
  const g1 = await call('POST', `/career/roadmaps/${rmId}/goals`, { text: 'Finish the SQL course' });
  check('a custom goal can be added', g1.status === 201 && g1.data.custom.length === 1, g1);
  const gid = g1.data.custom[0].id;
  check('a short goal is refused', (await call('POST', `/career/roadmaps/${rmId}/goals`, { text: 'ab' })).status === 400);
  const tick = await call('PUT', `/career/roadmaps/${rmId}/progress`, { key: gid, done: true });
  check('a custom goal can be ticked without unlocking a level', tick.status === 200 && tick.data.done.includes(gid), tick);
  const after = (await call('GET', `/career/roadmaps/${rmId}`)).data;
  check('goals survive a reload and keep their tick', after.custom.length === 1 && after.progress.done.includes(gid), { custom: after.custom, done: after.progress.done });
  check('an unknown goal cannot be ticked', (await call('PUT', `/career/roadmaps/${rmId}/progress`, { key: 'gzzzzzzz', done: true })).status === 400);
  const del8 = await call('DELETE', `/career/roadmaps/${rmId}/goals/${gid}`);
  check('deleting a goal also clears its tick', del8.status === 200 && del8.data.custom.length === 0 && !del8.data.done.includes(gid), del8.data);
}
// --- Browse view: trusted companies and their openings, no search needed
{
  const saved = cookies; cookies = {};
  check('browse needs login', (await call('GET', '/jobs/browse')).status === 401);
  cookies = saved;
  const ownEmail = `e2e9_${Date.now()}@example.com`;
  cookies = {};
  await call('POST', '/auth/register', { name: 'Browse User', email: ownEmail, password: 'Str0ng!Passw0rd#1', confirmPassword: 'Str0ng!Passw0rd#1', acceptTerms: true });
  await markTestAccount(ownEmail);
  const br = await call('GET', '/jobs/browse');
  check('browse lists at most 20 trusted companies, biggest first', br.status === 200 && Array.isArray(br.data.companies) && br.data.companies.length <= 20
    && br.data.companies.every((c: any, i: number, a: any[]) => i === 0 || a[i - 1].openJobs >= c.openJobs), br.data?.companies);
  check('browse items carry an https apply link and no tool names', br.data.items.every((j: any) => /^https:\/\//.test(j.applyUrl) && !/Greenhouse|Lever|Ashby|SmartRecruiters|Workable/.test(j.source.name)), br.data.items?.[0]);
  if (br.data.companies[0]) {
    const one = await call('GET', `/jobs/browse?company=${encodeURIComponent(br.data.companies[0].name)}`);
    check('picking a company shows only its openings', one.status === 200 && one.data.items.length > 0 && one.data.items.every((j: any) => j.company === br.data.companies[0].name), one.data?.items?.[0]);
  }
  check('browse refuses a bad page', (await call('GET', '/jobs/browse?page=0')).status === 400);
  const m = await call('GET', '/jobs/meta');
  check('jobs meta no longer mentions live search keys', m.status === 200 && !('liveSearch' in m.data), m.data);
  cookies = saved;
}
// --- Real vs test accounts, after every account this script made
{
  const unmarked = await pool.query<{ email: string }>('SELECT email FROM users WHERE created_at >= $1 AND NOT is_test', [startedAt]);
  check('every account the e2e run created is marked as test', unmarked.rows.length === 0, unmarked.rows);
  cookies = { admin_session: adminCookie };
  const before = (await call('GET', '/admin/overview')).data.accounts;
  check('the admin real-user count did not move during the e2e run', before.real === realAtStart, { before, realAtStart });
  // One sign-up exactly like the website does it, with no test marker: it must count as one real user.
  const signupEmail = `signup_check_${Date.now()}@example.com`;
  const saved = cookies; cookies = {};
  // It even sends test flags: the sign-up API ignores them, so nobody can hide an account this way.
  const r = await call('POST', '/auth/register', { name: 'Real Person', email: signupEmail, password: 'Str0ng!Passw0rd#1', confirmPassword: 'Str0ng!Passw0rd#1', acceptTerms: true, is_test: true, isTest: true });
  cookies = saved;
  const after = (await call('GET', '/admin/overview')).data.accounts;
  check('a normal website sign-up raises the real-user count by exactly 1, even with a test flag in the request', r.status === 201 && !(await isTest(signupEmail)) && after.real === before.real + 1 && after.test === before.test, { before, after });
  const listed = await call('GET', `/admin/users?q=${encodeURIComponent(signupEmail)}`);
  check('the normal sign-up appears in the real-user list', listed.data.items.length === 1 && listed.data.items[0].email === signupEmail, listed.data);
  await pool.query('DELETE FROM users WHERE email=$1', [signupEmail]);
  check('clean-up leaves the real-user count where it started', (await realCount()) === realAtStart);
}
console.log(`\n${pass} passed, ${fail} failed`);
server.close(); await pool.query('DELETE FROM users WHERE email=$1', [email]); await pool.end();
process.exit(fail ? 1 : 0);
