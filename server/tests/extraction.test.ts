import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { extractResume, parseProjects, parseSkills, splitSections, filterToSource, projectsLookMerged } from '../src/services/extractionService.js';
import { normalizeSkill, findTechnologies } from '../src/data/technologies.js';

const fixture = (name: string) => readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', name));

describe('synonym map', () => {
  it('normalises names', () => {
    expect(normalizeSkill('reactjs')).toBe('React');
    expect(normalizeSkill('node')).toBe('Node.js');
    expect(normalizeSkill('  Postgres ')).toBe('PostgreSQL');
    expect(normalizeSkill('Something Unknown')).toBe('Something Unknown');
  });
  it('finds technologies in free text but not ordinary words', () => {
    expect(findTechnologies('Built it with React, Node.js and MongoDB')).toEqual(expect.arrayContaining(['React', 'Node.js', 'MongoDB']));
    expect(findTechnologies('We will go and express our views quickly with swift action')).toEqual([]);
    expect(findTechnologies('Written in Go and Rust')).toEqual(expect.arrayContaining(['Go', 'Rust']));
  });
});

describe('skills parser', () => {
  it('handles groups, pipes, commas and duplicates', () => {
    const s = parseSkills(['Languages: JavaScript, Python, Java, SQL', 'Frameworks: ReactJS, Node, react', '• Git | Docker', 'Databases: MongoDB, PostgreSQL | Tools: Postman']);
    expect(s).toEqual(['JavaScript', 'Python', 'Java', 'SQL', 'React', 'Node.js', 'Git', 'Docker', 'MongoDB', 'PostgreSQL', 'Postman']);
  });
});

describe('projects parser', () => {
  it('splits projects and keeps tech with its own project', () => {
    const p = parseProjects([
      'Chatly - Real-time Chat App | React, Node.js, Socket.io, MongoDB',
      'Built a real-time messaging app supporting 500 concurrent users.',
      'Implemented JWT authentication',
      'ShopEasy E-commerce Site',
      'Developed a full stack online store with cart and payments flow.',
      'Tech Stack: Next.js, Express, PostgreSQL, Tailwind CSS',
    ]);
    expect(p).toHaveLength(2);
    expect(p[0]!.title).toBe('Chatly - Real-time Chat App');
    expect(p[0]!.tech_stack).toEqual(expect.arrayContaining(['React', 'Node.js', 'Socket.io', 'MongoDB', 'JWT']));
    expect(p[0]!.tech_stack).not.toContain('Next.js');
    expect(p[1]!.title).toBe('ShopEasy E-commerce Site');
    expect(p[1]!.tech_stack).toEqual(expect.arrayContaining(['Next.js', 'Express', 'PostgreSQL', 'Tailwind CSS']));
    expect(p[1]!.description).toContain('full stack online store');
  });
  it('treats verb-led lines without a period as description, not a new project', () => {
    const p = parseProjects(['Portfolio Website', 'Built a responsive site using React', 'Deployed it on Vercel']);
    expect(p).toHaveLength(1);
    expect(p[0]!.description).toContain('Deployed it on Vercel');
  });
  it('handles bulleted descriptions', () => {
    const p = parseProjects(['Weather App', '• Fetched data from a public API', '• Displayed forecasts using React']);
    expect(p).toHaveLength(1);
    expect(p[0]!.tech_stack).toContain('React');
  });
});

describe('section splitting', () => {
  it('recognises heading variants', () => {
    const { sections } = splitSections('Name\nTECHNICAL SKILLS:\nJava\nAcademic Projects\nApp one\nWork Experience\nIntern at X');
    expect(sections.skills).toEqual(['Java']);
    expect(sections.projects).toEqual(['App one']);
    expect(sections.experience).toEqual(['Intern at X']);
  });
});

describe('real PDF extraction', () => {
  it('extracts skills, projects and private contact from a text PDF', async () => {
    const r = await extractResume(fixture('resume1.pdf'));
    expect(r.pages).toBe(1);
    expect(r.skills).toEqual(expect.arrayContaining(['JavaScript', 'Python', 'React', 'Node.js', 'MongoDB', 'PostgreSQL', 'Docker']));
    expect(r.projects.map((p) => p.title)).toEqual(['Chatly - Real-time Chat App', 'ShopEasy E-commerce Site']);
    expect(r.contact.email).toBe('priya.sharma@gmail.com');
    expect(r.contact.phone).toContain('98765');
    expect(r.contact.name).toBe('Priya Sharma');
    expect(r.confidence).toBe('high');
    expect(r.usedAi).toBe(false);
  });
  it('rejects non-PDF content and corrupt files', async () => {
    await expect(extractResume(Buffer.from('hello world, definitely not a pdf'))).rejects.toMatchObject({ code: 'FILE_INVALID' });
    await expect(extractResume(Buffer.from('%PDF-1.4 garbage'))).rejects.toMatchObject({ code: 'FILE_INVALID' });
  });
});

describe('AI assist guard (no invented items)', () => {
  it('drops anything that is not in the source text', () => {
    const source = 'Skills: React, Node.js\nChatly Chat App built with React and Node.js';
    const out = filterToSource(
      {
        skills: ['React', 'Kubernetes'],
        projects: [
          { title: 'Chatly Chat App', tech_stack: ['React', 'Rust'], description: 'Chatly Chat App built with React and Node.js' },
          { title: 'Invented Project', tech_stack: [], description: 'x' },
        ],
      },
      source,
    );
    expect(out.skills).toEqual(['React']);
    expect(out.projects).toHaveLength(1);
    expect(out.projects[0]!.tech_stack).toEqual(['React']);
  });
});

describe('several projects must not collapse into one', () => {
  // Bulleted titles with no dates: a plain parser reads this as one project.
  const lines = [
    '• Chat App – Real-time chat built with React and Socket.io for 500 users',
    '• Weather Dashboard – Shows forecasts using OpenWeather API and Chart.js',
    '• Expense Tracker – Tracks spending with Node.js and MongoDB',
    '• Portfolio Site – Personal website using HTML, CSS and JavaScript',
  ];
  it('flags a merged result so the whole-resume AI reading runs', () => {
    const parsed = parseProjects(lines);
    expect(parsed.length).toBeLessThan(4);
    expect(projectsLookMerged(parsed, lines)).toBe(true);
  });
  it('does not flag a clean result', () => {
    const clean = ['Chat App | React, Node.js', 'Real-time chat for 500 users with rooms and typing indicators.', 'Blog Engine | Django', 'A blogging platform with markdown posts and comments for readers.'];
    const parsed = parseProjects(clean);
    expect(parsed.length).toBe(2);
    expect(projectsLookMerged(parsed, clean)).toBe(false);
  });
  it('flags an empty result when the section has text', () => {
    expect(projectsLookMerged([], lines)).toBe(true);
    expect(projectsLookMerged([], ['one line'])).toBe(false);
  });
});

describe('only resumes are accepted', () => {
  it('rejects a PDF that is not a resume', async () => {
    const fs = await import('node:fs');
    const invoice = fs.readFileSync(new URL('./fixtures/invoice.pdf', import.meta.url));
    await expect(extractResume(invoice)).rejects.toMatchObject({ code: 'FILE_INVALID', message: expect.stringContaining('valid resume') });
  });
  it('still accepts a real resume', async () => {
    const fs = await import('node:fs');
    const resume = fs.readFileSync(new URL('./fixtures/resume1.pdf', import.meta.url));
    const out = await extractResume(resume);
    expect(out.skills.length).toBeGreaterThan(3);
    expect(out.projects.length).toBeGreaterThanOrEqual(1);
    expect(out.projects.every((p) => p.title.trim().length > 0)).toBe(true);
  });
});
