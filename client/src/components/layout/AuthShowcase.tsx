import { useEffect, useState } from 'react';
import { AnimatePresence, m, useReducedMotion } from 'motion/react';
import { Briefcase, Check, Lock, Mic } from 'lucide-react';
import { S } from '@/content/strings';
import { Brand } from '@/components/brand/Brand';
import { cx } from '@/utils/format';

const s = S.auth.showcase;

/** Four short "programs", one per part of the app. Each lights up its card while it types. */
const SNIPPETS: Array<{ file: string; lines: string[] }> = [
  { file: 'resume.ts', lines: [
    "const resume = await upload('my_resume.pdf');",
    'const skills = extractSkills(resume);',
    '// React, Node.js, SQL, Git, DSA',
    "const score = readiness(resume, 'SDE Intern');",
    'console.log(score); // 82',
  ] },
  { file: 'roadmap.ts', lines: [
    "const plan = roadmap({ role: 'SDE Intern', skills });",
    "plan.levels[0].name; // 'Foundation'",
    'plan.complete(1);    // Level 1 cleared',
    'plan.xp;             // +120 XP',
  ] },
  { file: 'interview.ts', lines: [
    "const round = interview.start('technical');",
    'await round.ask(); // "Explain a hash map"',
    'await round.listen({ voice: true });',
    'round.feedback();  // clear and structured',
  ] },
  { file: 'jobs.ts', lines: [
    "const jobs = await findJobs({ role: 'SDE Intern' });",
    'jobs.length;       // fresh from company sites',
    "jobs[0].company;   // 'Swiggy'",
    'jobs[0].apply();   // opens the real page',
  ] },
];

/** Tiny highlighter: comments, strings, keywords and calls. Enough to read like an editor. */
function Highlight({ text }: { text: string }) {
  const parts: Array<{ t: string; c: string }> = [];
  const re = /(\/\/.*$)|('[^']*'?|"[^"]*"?)|\b(const|await|true|false)\b|(\b[a-zA-Z_]+)(?=\()|(\b\d+\b)/g;
  let last = 0;
  for (let mt = re.exec(text); mt; mt = re.exec(text)) {
    if (mt.index > last) parts.push({ t: text.slice(last, mt.index), c: 'text-[rgb(226_232_229)]' });
    const c = mt[1] ? 'text-[rgb(132_160_150)] italic' : mt[2] ? 'text-[rgb(226_196_126)]' : mt[3] ? 'text-[rgb(240_150_120)]' : mt[4] ? 'text-[rgb(140_200_255)]' : 'text-[rgb(190_160_255)]';
    parts.push({ t: mt[0], c });
    last = mt.index + mt[0].length;
  }
  if (last < text.length) parts.push({ t: text.slice(last), c: 'text-[rgb(226_232_229)]' });
  return <>{parts.map((p, i) => <span key={i} className={p.c}>{p.t}</span>)}</>;
}

/** Types the current snippet character by character, then moves to the next one. */
function useTyping(reduced: boolean) {
  const [step, setStep] = useState(0);
  const [chars, setChars] = useState(0);
  const full = SNIPPETS[step]!.lines.join('\n');
  useEffect(() => {
    if (reduced) { setChars(full.length); return; }
    if (chars < full.length) {
      const id = setTimeout(() => setChars((c) => Math.min(full.length, c + (full[c] === ' ' ? 2 : 1))), 26);
      return () => clearTimeout(id);
    }
    const id = setTimeout(() => { setStep((x) => (x + 1) % SNIPPETS.length); setChars(0); }, 2400);
    return () => clearTimeout(id);
  }, [chars, full, reduced]);
  return { step, typed: full.slice(0, chars), done: chars >= full.length, setStep: (n: number) => { setStep(n); setChars(0); } };
}

const float = (reduced: boolean, d: number, y = 10) => (reduced ? {} : { animate: { y: [0, -y, 0] }, transition: { duration: 6 + d, repeat: Infinity, ease: 'easeInOut' as const, delay: d } });

/** A floating card. `on` = the code is talking about this part right now. */
function Card({ on, className, children, delay, reduced, label }: { on: boolean; className: string; children: React.ReactNode; delay: number; reduced: boolean; label: string }) {
  return (
    <m.div {...float(reduced, delay, 6)} className={cx('relative', className)} aria-label={label} role="img">
      <div className={cx('rounded-2xl border bg-[rgb(18_34_30/0.92)] p-4 shadow-[0_24px_60px_-20px_rgb(0_0_0/0.7)] backdrop-blur transition-all duration-500',
        on ? 'scale-[1.06] border-[rgb(226_196_126/0.85)] shadow-[0_0_0_1px_rgb(226_196_126/0.4),0_30px_70px_-20px_rgb(0_0_0/0.8)]' : 'border-[rgb(247_247_244/0.12)] opacity-80')}>
        {children}
      </div>
    </m.div>
  );
}

/** The left side of login and register: an editor writing Beyond Resume, with the app's parts floating around it. */
export function AuthShowcase() {
  const reduced = Boolean(useReducedMotion());
  const { step, typed, done, setStep } = useTyping(reduced);
  const snip = SNIPPETS[step]!;
  const lines = typed.split('\n');
  const log = s.log.slice(0, step + (done ? 1 : 0));

  return (
    <div className="relative flex h-full min-h-screen flex-col overflow-hidden bg-sidebar p-8 text-[rgb(247_247_244)] xl:p-12">
      {/* backdrop: soft glows and a faint grid */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -left-24 top-10 h-96 w-96 rounded-full bg-[rgb(226_196_126/0.12)] blur-3xl" />
        <div className="absolute -right-20 bottom-0 h-[28rem] w-[28rem] rounded-full bg-[rgb(70_140_120/0.18)] blur-3xl" />
        <div className="absolute inset-0 opacity-[0.07] [background-image:linear-gradient(rgb(247_247_244)_1px,transparent_1px),linear-gradient(90deg,rgb(247_247_244)_1px,transparent_1px)] [background-size:44px_44px]" />
      </div>

      <Brand tone="light" className="relative" tagline />

      {/* stage */}
      <div className="relative mx-auto my-5 flex w-full max-w-3xl flex-1 flex-col justify-center gap-4 [perspective:1400px] xl:gap-5">
        <div className="order-1 flex items-start justify-between gap-4">
        <Card on={step === 0} reduced={reduced} delay={0} label={s.scoreLabel} className="z-20 w-44">
          <div className="flex items-center gap-3">
            <svg viewBox="0 0 44 44" className="h-14 w-14 -rotate-90" aria-hidden>
              <circle cx="22" cy="22" r="18" fill="none" stroke="rgb(247 247 244 / 0.12)" strokeWidth="5" />
              <m.circle cx="22" cy="22" r="18" fill="none" stroke="rgb(226 196 126)" strokeWidth="5" strokeLinecap="round" strokeDasharray="113.1"
                initial={{ strokeDashoffset: 113.1 }} animate={{ strokeDashoffset: step === 0 || reduced ? 113.1 * 0.18 : 113.1 * 0.4 }} transition={{ duration: 1.2 }} />
            </svg>
            <div><div className="font-display text-2xl leading-none">82%</div><div className="mt-1 text-[0.7rem] text-[rgb(247_247_244/0.65)]">{s.score}</div></div>
          </div>
        </Card>

        <Card on={step === 1} reduced={reduced} delay={1.2} label={s.roadmapLabel} className="z-20 w-48">
          <div className="text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-[rgb(226_196_126)]">{s.roadmap}</div>
          <div className="mt-3 flex items-center">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center">
                <span className={cx('grid h-8 w-8 place-items-center rounded-full border-b-[3px] text-xs font-bold',
                  i === 0 ? 'border-[rgb(40_110_70)] bg-[rgb(80_170_110)] text-white' : i === 1 ? 'border-[rgb(150_120_50)] bg-[rgb(226_196_126)] text-[rgb(20_30_25)]' : 'border-[rgb(60_70_66)] bg-[rgb(90_100_96)] text-[rgb(200_205_202)]')}>
                  {i === 0 ? <Check className="h-4 w-4" /> : i === 2 ? <Lock className="h-3.5 w-3.5" /> : 2}
                </span>
                {i < 2 && <span className={cx('h-[3px] w-6', i === 0 ? 'bg-[rgb(80_170_110)]' : 'bg-[rgb(247_247_244/0.2)]')} />}
              </div>
            ))}
          </div>
          <div className="mt-2 text-[0.7rem] text-[rgb(247_247_244/0.65)]">{s.level}</div>
        </Card>

        </div>
        {/* editor */}
        <m.div initial={{ opacity: 0, rotateX: 18, rotateY: -14, y: 30 }} animate={{ opacity: 1, rotateX: 8, rotateY: -10, y: 0 }} transition={{ duration: 1, ease: [0.22, 0.8, 0.24, 1] }}
          className="relative z-10 order-2 mx-auto w-[92%] max-w-xl rounded-2xl border border-[rgb(226_196_126/0.3)] bg-[rgb(10_20_17/0.95)] shadow-[0_50px_120px_-30px_rgb(0_0_0/0.9)] [transform-style:preserve-3d]">
          <div className="flex items-center gap-2 border-b border-[rgb(247_247_244/0.08)] px-4 py-3">
            <span className="h-2.5 w-2.5 rounded-full bg-[rgb(240_110_100)]" /><span className="h-2.5 w-2.5 rounded-full bg-[rgb(240_190_90)]" /><span className="h-2.5 w-2.5 rounded-full bg-[rgb(110_200_130)]" />
            <div className="ml-3 flex gap-1" role="tablist" aria-label={s.filesLabel}>
              {SNIPPETS.map((x, i) => (
                <button key={x.file} type="button" role="tab" aria-selected={i === step} onClick={() => setStep(i)}
                  className={cx('rounded-md px-2.5 py-1 font-mono text-[0.7rem] transition', i === step ? 'bg-[rgb(247_247_244/0.1)] text-[rgb(226_196_126)]' : 'text-[rgb(247_247_244/0.45)] hover:text-[rgb(247_247_244/0.8)]')}>
                  {x.file}
                </button>
              ))}
            </div>
          </div>
          <pre className="min-h-[10.5rem] overflow-hidden px-5 py-4 font-mono text-[0.8rem] leading-[1.75] xl:text-[0.86rem]" aria-label={`${snip.file}: ${snip.lines.join(' ')}`}>
            {lines.map((ln, i) => (
              <div key={`${step}-${i}`} className="flex">
                <span aria-hidden className="mr-4 w-4 shrink-0 select-none text-right text-[rgb(247_247_244/0.25)]">{i + 1}</span>
                <code className="whitespace-pre-wrap break-all"><Highlight text={ln} />{i === lines.length - 1 && !reduced && <span aria-hidden className="ml-px inline-block h-[1.05em] w-[7px] translate-y-[3px] animate-pulse bg-[rgb(226_196_126)]" />}</code>
              </div>
            ))}
          </pre>
        </m.div>

        <div className="order-3 flex items-end justify-between gap-4">
        <Card on={step === 2} reduced={reduced} delay={0.6} label={s.interviewLabel} className="z-20 w-52">
          <div className="flex items-center gap-2 text-[0.75rem] font-semibold"><Mic className="h-3.5 w-3.5 text-[rgb(226_196_126)]" aria-hidden />{s.interview}</div>
          <div className="mt-3 flex h-8 items-end gap-[3px]" aria-hidden>
            {Array.from({ length: 18 }, (_, i) => (
              <m.span key={i} className="w-[5px] rounded-full bg-[rgb(226_196_126)]"
                animate={reduced ? { height: 8 + ((i * 7) % 20) } : { height: [6, 10 + ((i * 13) % 22), 6] }}
                transition={{ duration: 0.9 + (i % 5) * 0.15, repeat: Infinity, ease: 'easeInOut', delay: i * 0.05 }} />
            ))}
          </div>
        </Card>

        <Card on={step === 3} reduced={reduced} delay={1.8} label={s.jobLabel} className="z-20 w-56">
          <div className="flex items-center gap-2 text-[0.7rem] text-[rgb(247_247_244/0.65)]"><Briefcase className="h-3.5 w-3.5 text-[rgb(226_196_126)]" aria-hidden />Swiggy · Bengaluru</div>
          <div className="mt-1 font-serif text-[1.05rem]">{s.jobTitle}</div>
          <div className="mt-3 inline-flex items-center gap-1 rounded-lg bg-[rgb(226_196_126)] px-3 py-1.5 text-[0.75rem] font-semibold text-[rgb(20_30_25)]">{s.apply} →</div>
        </Card>
        </div>
      </div>

      {/* terminal + headline */}
      <div className="relative grid gap-5 xl:grid-cols-[1fr_1.1fr] xl:items-end">
        <div>
          <h2 className="text-[2rem] leading-[1.1] text-[rgb(247_247_244)] xl:text-[2.3rem]">{S.auth.sideTitle}</h2>
          <p className="mt-3 text-sm text-[rgb(247_247_244/0.7)]">{S.auth.sideFoot}</p>
        </div>
        <div className="rounded-xl border border-[rgb(247_247_244/0.1)] bg-[rgb(6_14_12/0.75)] p-4 font-mono text-[0.75rem]" aria-live="off">
          <div className="text-[rgb(247_247_244/0.4)]">$ beyond-resume run</div>
          <AnimatePresence initial={false}>
            {log.map((l) => (
              <m.div key={l} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="mt-1 text-[rgb(150_220_170)]">✓ <span className="text-[rgb(226_232_229)]">{l}</span></m.div>
            ))}
          </AnimatePresence>
          {log.length < s.log.length && <div className="mt-1 text-[rgb(247_247_244/0.4)]">…</div>}
        </div>
      </div>
    </div>
  );
}
