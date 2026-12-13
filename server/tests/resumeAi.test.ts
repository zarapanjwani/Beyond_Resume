import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';

process.env.GEMINI_API_KEY = 'test-gemini-key';
process.env.GEMINI_MODEL = 'test-gemini-model';
process.env.GROQ_API_KEY = '';
process.env.GROQ_MODEL = '';
process.env.AI_TIMEOUT_MS = '2000';

// A resume whose headings our own reader does not know ("What I Know", "Things I Built").
const RESUME = [
  'Priya Sharma',
  'priya.sharma@gmail.com | +91 98765 43210 | github.com/priya',
  'What I Know',
  'React, Node.js, MongoDB and Docker. Comfortable with Python.',
  'Things I Built',
  'Chatly - a real-time chat app made with React and Node.js. It supports group rooms and typing indicators for many users.',
  'Education',
  'B.Tech Computer Science, 2025',
].join('\n');

vi.mock('../src/utils/pdfReader.js', () => ({
  MIN_TEXT_CHARS: 50,
  SCANNED_PDF_MESSAGE: 'scanned',
  readPdf: async () => ({ text: RESUME, pages: 1 }),
}));

const bodies: string[] = [];
afterEach(() => {
  vi.unstubAllGlobals();
  bodies.length = 0;
});

let extractResume: typeof import('../src/services/extractionService.js').extractResume;
let textForAi: typeof import('../src/services/extractionService.js').textForAi;
beforeAll(async () => {
  ({ extractResume, textForAi } = await import('../src/services/extractionService.js'));
});

const reply = (obj: unknown) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }] }), { status: 200 });

describe('AI reads the whole resume when our reader finds little', () => {
  it('finds skills and projects under unknown headings, without sending name or contact details', async () => {
    vi.stubGlobal('fetch', async (_u: string, init: RequestInit) => {
      bodies.push(String(init.body));
      return reply({
        skills: ['React', 'Node.js', 'MongoDB', 'Docker', 'Python', 'Kubernetes'],
        projects: [{ title: 'Chatly', tech_stack: ['React', 'Node.js'], description: 'a real-time chat app made with React and Node.js. It supports group rooms and typing indicators' }],
      });
    });
    const r = await extractResume(Buffer.from('x'));
    expect(r.usedAi).toBe(true);
    expect(r.skills).toEqual(expect.arrayContaining(['React', 'Node.js', 'MongoDB', 'Docker', 'Python']));
    expect(r.skills).not.toContain('Kubernetes'); // not in the resume text, so it is dropped
    expect(r.projects.map((p) => p.title)).toEqual(['Chatly']);
    expect(bodies).toHaveLength(1);
    for (const secret of ['Priya', 'Sharma', 'priya.sharma@gmail.com', '98765', 'github.com']) expect(bodies[0]).not.toContain(secret);
    expect(bodies[0]).toContain('Things I Built');
  });

  it('still returns an empty result (not a crash) when AI is down', async () => {
    vi.stubGlobal('fetch', async () => new Response('down', { status: 503 }));
    const r = await extractResume(Buffer.from('x'));
    expect(r.usedAi).toBe(false);
    expect(Array.isArray(r.skills)).toBe(true);
  });
});

describe('textForAi', () => {
  const none = { name: null, email: null, phone: null, links: [] };
  it('drops the name and contact lines but keeps the content', () => {
    const out = textForAi('Priya Sharma\npriya@gmail.com | +91 98765 43210\nSkills\nJava', none);
    expect(out).toBe('Skills\nJava');
  });
  it('keeps real content that comes before a recognised heading', () => {
    const out = textForAi('Priya Sharma\nWhat I Know\nReact, Node.js\nEducation\nB.Tech', none);
    expect(out).toContain('React, Node.js');
    expect(out).not.toContain('Priya');
  });
});
