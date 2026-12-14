/**
 * Load test: 60 different users at the same moment, each doing something different, against
 * 6 server copies that run exactly like Vercel copies (real handler, real database, fake AI).
 * Every account it makes is a test account (is_test) and is deleted at the end; real users are
 * counted before and after and must be unchanged.
 *
 *   npm run load:60
 *
 * Database used by the copies (same as on Vercel):
 *   LOAD_DATABASE_URL  (default: DATABASE_URL)          the address the app serves users with
 *   LOAD_SESSION_URL   (default: DATABASE_SESSION_URL)  the address for database locks, if the first is pooled
 * LOAD_USERS sets the number of users (default 60).
 */
import 'dotenv/config';
import { spawn, type ChildProcess } from 'node:child_process';

const USERS = Number(process.env.LOAD_USERS ?? 60);
const COPIES = 6;
const BASE_PORT = 4300;
const ORIGIN = 'https://loadtest.example.com';
const RUN = `load60_${Date.now()}`;

const childEnv = {
  ...process.env,
  VERCEL: '1', NODE_ENV: 'production', CLIENT_ORIGIN: ORIGIN, TRUST_PROXY_HOPS: '1', DB_POOL_MAX: '3',
  DATABASE_URL: (process.env.LOAD_DATABASE_URL || process.env.DATABASE_URL || '').trim(),
  DATABASE_SESSION_URL: (process.env.LOAD_SESSION_URL ?? process.env.DATABASE_SESSION_URL ?? '').trim(),
};

/* ------------------------------------------------------------------ start the copies */
const children: ChildProcess[] = [];
let busyWaitsLogged = 0;
await Promise.all(Array.from({ length: COPIES }, (_, i) => new Promise<void>((resolve, reject) => {
  const c = spawn(process.execPath, ['--import', 'tsx', 'scripts/load-copy.mts', String(BASE_PORT + i)], { env: childEnv, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
  children.push(c);
  const onLine = (b: Buffer) => {
    const s = b.toString();
    busyWaitsLogged += (s.match(/Database busy/g) ?? []).length;
    if (/"level":(50|60)|Invalid or missing/.test(s)) console.log(`[copy ${i}]`, s.replace(/postgres(ql)?:\/\/\S+/g, '[url]').slice(0, 300));
  };
  c.stdout!.on('data', onLine); c.stderr!.on('data', onLine);
  c.on('message', (m) => m === 'ready' && resolve());
  c.on('exit', (code) => reject(new Error(`copy ${i} exited ${code}`)));
})));
const kind = /-pooler\.|:6543\//.test(childEnv.DATABASE_URL) ? 'pooled' : 'direct';
console.log(`${COPIES} server copies ready (Vercel mode, ${kind} database address, up to 3 connections each)`);

const { pool } = await import('../src/db/pool.js');
const { markTestAccount } = await import('./testAccounts.mts');
const realBefore = (await pool.query<{ n: number }>('SELECT COUNT(*)::int n FROM users WHERE NOT is_test')).rows[0]!.n;

/* ------------------------------------------------------------------ a browser-like client */
type Problem = { user: number; scenario: string; step: string; status: number; message: string };
const problems: Problem[] = [];
const latencies: number[] = [];
let requests = 0, waits = 0;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function client(i: number) {
  const port = BASE_PORT + (i % COPIES);
  const ip = `10.${(i >> 8) & 255}.${i & 255}.${7 + (i % 200)}`; // each user has their own IP, like real visitors
  const cookies: Record<string, string> = {};
  // Same retry rules as the website (client/src/services/api.ts).
  async function send(method: string, path: string, body?: unknown, form?: FormData): Promise<Response> {
    const headers: Record<string, string> = { 'X-Requested-With': 'fetch', Origin: ORIGIN, 'X-Forwarded-For': ip, Cookie: Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; ') };
    let payload: BodyInit | undefined;
    if (form) payload = form; else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
    const until = Date.now() + 90_000;
    for (let wait = 1_000; ; wait = Math.min(wait * 1.6, 8_000)) {
      const t = Date.now();
      let r: Response | null = null;
      try { r = await fetch(`http://localhost:${port}/api/v1${path}`, { method, headers, body: payload }); } catch { r = null; }
      requests++; latencies.push(Date.now() - t);
      const canWait = Date.now() + wait < until;
      let busy = false;
      if (r && r.status === 503) { try { busy = (await r.clone().json())?.error?.code === 'UNAVAILABLE'; } catch { /* not JSON */ } }
      if (canWait && (busy || (!r && method === 'GET') || (r && method === 'GET' && (r.status === 502 || r.status === 504)))) { waits++; await sleep(wait + Math.random() * 500); continue; }
      if (!r) throw new Error('network error');
      for (const c of r.headers.getSetCookie?.() ?? []) { const [kv] = c.split(';'); const [k, ...v] = kv!.split('='); cookies[k!] = v.join('='); }
      return r;
    }
  }
  async function call(scenario: string, step: string, method: string, path: string, body?: unknown, form?: FormData): Promise<any> {
    let r: Response;
    try { r = await send(method, path, body, form); } catch (e) { problems.push({ user: i, scenario, step, status: 0, message: (e as Error).message }); return null; }
    const text = await r.text();
    let j: any = null; try { j = JSON.parse(text); } catch { j = { raw: text.slice(0, 200) }; }
    if (r.status >= 400) problems.push({ user: i, scenario, step, status: r.status, message: j?.error?.message ?? j?.raw ?? '' });
    return { status: r.status, ...(j ?? {}) };
  }
  return { call, send };
}

/* ------------------------------------------------------------------ what each user does */
const SCENARIOS = ['jobs', 'interview', 'aptitude', 'chat', 'jd-match', 'browse'] as const;
const done: Record<string, number> = Object.fromEntries(SCENARIOS.map((s) => [s, 0]));
const total: Record<string, number> = Object.fromEntries(SCENARIOS.map((s) => [s, 0]));

/** A confirmed resume and role suggestions, as if the user had uploaded one (upload itself needs a PDF and the AI). */
async function addResume(userId: string) {
  await pool.query(`INSERT INTO resumes (user_id, source, label, status, skills, projects, confirmed_at) VALUES ($1,'uploaded','Load resume','ready',$2,$3,now())`,
    [userId, JSON.stringify(['SQL', 'React', 'Node.js']), JSON.stringify([{ title: 'Chatly', tech_stack: ['React', 'Node.js'], description: 'Built a chat app' }])]);
  const rid = (await pool.query('SELECT id FROM resumes WHERE user_id=$1', [userId])).rows[0].id;
  await pool.query('INSERT INTO career_recommendations (user_id, resume_id, resume_label, roles) VALUES ($1,$2,$3,$4)', [userId, rid, 'Load resume', JSON.stringify(['Backend Developer', 'Data Analyst', 'Full Stack Developer', 'Frontend Developer', 'QA Engineer'].map((r) => ({ role: r })))]);
}

const letters = (i: number) => `${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26) % 26)}`;

async function user(i: number, start: Promise<void>) {
  const scenario = SCENARIOS[i % SCENARIOS.length]!;
  total[scenario]!++;
  const { call, send } = client(i);
  const email = `${RUN}_${i}@example.com`;
  const before = problems.length;
  await start; // everyone begins at the same moment
  const reg = await call(scenario, 'register', 'POST', '/auth/register', { name: `Load User ${letters(i)}`, email, password: 'Str0ng!Passw0rd#1', confirmPassword: 'Str0ng!Passw0rd#1', acceptTerms: true });
  if (!reg || reg.status >= 300) return;
  await markTestAccount(email);
  const me = await call(scenario, 'me', 'GET', '/me');
  const userId = me?.data?.user?.id ?? me?.data?.id;
  await Promise.all([call(scenario, 'config', 'GET', '/config'), call(scenario, 'credits', 'GET', '/credits'), call(scenario, 'dashboard', 'GET', '/dashboard')]);
  await call(scenario, 'onboarding', 'POST', '/onboarding', { experienceLevel: ['fresher', '0-1', '1-3', '3-5'][i % 4], targetRole: 'Backend Developer' });

  if (scenario === 'jobs') {
    await call(scenario, 'jobs meta', 'GET', '/jobs/meta');
    await call(scenario, 'jobs search', 'POST', '/jobs/search', { roleText: ['Backend Developer', 'Junior Web Developer', 'Data Analyst'][i % 3], city: ['Pune', 'Ahmedabad', 'Bengaluru'][i % 3], radiusKm: 80, experience: ['fresher', '0-1'] });
    await call(scenario, 'jobs search remote', 'POST', '/jobs/search', { roleText: 'Frontend Developer', modes: ['remote'], skills: ['React'] });
    await call(scenario, 'jobs browse', 'GET', '/jobs/browse');
    await call(scenario, 'saved jobs', 'GET', '/jobs/saved');
  } else if (scenario === 'interview' || scenario === 'aptitude') {
    await addResume(userId);
    await call(scenario, 'interview setup', 'GET', '/interview/setup');
    const created = await call(scenario, 'create interview', 'POST', '/interview/sessions', { role: 'Backend Developer', rounds: [scenario === 'interview' ? 'technical' : 'aptitude'], difficulty: 'intermediate', level: 'fresher' });
    const sid = created?.data?.sessionId;
    if (sid) {
      const st = (await call(scenario, 'state', 'GET', `/interview/sessions/${sid}/state`))?.data;
      const round = st?.rounds?.[0];
      const started = (await call(scenario, 'start round', 'POST', `/interview/sessions/${sid}/rounds/${round?.id}/start`))?.data;
      if (scenario === 'interview') {
        let cur = started?.currentQuestion; let n = 0;
        while (cur && n++ < 8) {
          await call(scenario, 'start timer', 'POST', `/interview/questions/${cur.id}/start-timer`);
          const r = await call(scenario, 'answer', 'POST', `/interview/questions/${cur.id}/answer`, { text: 'An index is a b-tree structure that speeds up query lookups on a column in the database', inputMode: 'text' });
          cur = r?.data?.state?.currentQuestion;
        }
      } else {
        for (const q of started?.questions ?? []) await call(scenario, 'aptitude answer', 'POST', `/interview/questions/${q.id}/answer`, { selectedIndex: (q.id.charCodeAt(0) + i) % 4 });
      }
      await call(scenario, 'state after', 'GET', `/interview/sessions/${sid}/state`);
      await call(scenario, 'report', 'GET', `/interview/sessions/${sid}/report`);
      await call(scenario, 'history', 'GET', '/interview/sessions');
    }
  } else if (scenario === 'chat') {
    const conv = await call(scenario, 'new chat', 'POST', '/chat/conversations', {});
    const cid = conv?.data?.id;
    if (cid) {
      const r = await send('POST', `/chat/conversations/${cid}/messages`, { content: 'What should I learn next for backend roles?' });
      const text = await r.text();
      if (r.status !== 200 || !text.includes('"type":"done"')) problems.push({ user: i, scenario, step: 'chat reply', status: r.status, message: text.slice(0, 160) });
      await call(scenario, 'chat messages', 'GET', `/chat/conversations/${cid}/messages`);
      await call(scenario, 'chat list', 'GET', '/chat/conversations');
    }
  } else if (scenario === 'jd-match') {
    await addResume(userId);
    const fd = new FormData();
    fd.append('jdText', 'We are hiring a Django Developer. Must know SQL, Django and React. Docker is a plus. You will build APIs and work with a small team on new product features every week.');
    const jd = await call(scenario, 'jd match', 'POST', '/jd-matches', undefined, fd);
    if (jd?.data?.id) await call(scenario, 'jd list', 'GET', '/jd-matches');
  } else {
    for (const p of ['/profile', '/notifications', '/resumes', '/onboarding', '/interview/sessions', '/chat/conversations', '/jobs/meta', '/dashboard']) await call(scenario, `open ${p}`, 'GET', p);
  }
  if (problems.length === before) done[scenario]!++;
}

/* ------------------------------------------------------------------ run */
let go!: () => void;
const start = new Promise<void>((r) => { go = r; });
const all = Array.from({ length: USERS }, (_, i) => user(i, start).catch((e) => {
  problems.push({ user: i, scenario: SCENARIOS[i % SCENARIOS.length]!, step: 'test script', status: -1, message: String((e as Error).message) });
}));
console.log(`${USERS} users start now, all at the same moment...`);
const t0 = Date.now();
go();
await Promise.all(all);
const secs = ((Date.now() - t0) / 1000).toFixed(1);

/* ------------------------------------------------------------------ report */
latencies.sort((a, b) => a - b);
const pct = (p: number) => (latencies[Math.min(latencies.length - 1, Math.floor((p / 100) * latencies.length))]! / 1000).toFixed(2);
console.log(`\nFinished in ${secs}s. Requests: ${requests}. Times the app waited because the database was busy: server ${busyWaitsLogged}, browser ${waits}.`);
console.log(`Response time: median ${pct(50)}s, 95% under ${pct(95)}s, slowest ${pct(100)}s`);
console.log('\nUsers who finished everything without any error:');
for (const s of SCENARIOS) console.log(`  ${s.padEnd(10)} ${done[s]}/${total[s]}`);
console.log(`  ${'ALL'.padEnd(10)} ${Object.values(done).reduce((a, b) => a + b, 0)}/${USERS}`);
if (problems.length) {
  console.log(`\nErrors seen by users: ${problems.length}`);
  const groups = new Map<string, number>();
  for (const p of problems) { const k = `${p.scenario} / ${p.step} -> ${p.status} ${p.message}`.slice(0, 200); groups.set(k, (groups.get(k) ?? 0) + 1); }
  for (const [k, n] of [...groups.entries()].sort((a, b) => b[1] - a[1])) console.log(`  ${n}x  ${k}`);
} else console.log('\nErrors seen by users: 0');

/* ------------------------------------------------------------------ clean up (only this run's accounts) */
await pool.query('UPDATE users SET is_test = true WHERE email LIKE $1 AND NOT is_test', [`${RUN}\\_%`]);
const del = await pool.query('DELETE FROM users WHERE is_test = true AND email LIKE $1', [`${RUN}\\_%`]);
const realAfter = (await pool.query<{ n: number }>('SELECT COUNT(*)::int n FROM users WHERE NOT is_test')).rows[0]!.n;
console.log(`\nCleanup: deleted ${del.rowCount} test accounts. Real users before ${realBefore}, after ${realAfter} (unchanged: ${realBefore === realAfter}).`);
for (const c of children) c.kill();
await pool.end();
process.exit(problems.length ? 1 : 0);
