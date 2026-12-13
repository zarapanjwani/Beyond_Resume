import { describe, it, expect } from 'vitest';
import { builderDataSchema, validateBuilderComplete, compactBuilderData, emptyBuilderData } from '../src/schemas/builder.js';
import { makePlaceholders, evaluatePolish } from '../src/services/builderService.js';
import { buildFactSource } from '../src/services/fabricationCheck.js';
import { renderResumeHtml } from '../src/templates/resume/index.js';

const full = () =>
  builderDataSchema.parse({
    personal: { fullName: 'Priya Sharma', email: 'priya@example.com', phone: '+91 98765 43210', location: 'Delhi', links: [{ label: 'GitHub', url: 'https://github.com/priya' }] },
    education: [{ degree: 'B.Tech', field: 'Computer Science', institution: 'ABC Institute', endYear: '2027' }],
    skills: [{ category: 'Languages', items: ['JavaScript', 'Python', 'SQL'] }],
    projects: [{ title: 'Chatly', techStack: ['React', 'Socket.io'], description: 'Built a chat app for 500 users.' }],
    experience: [{ role: 'Intern', company: 'Acme Corp', startDate: 'Jun 2024', endDate: 'Aug 2024', current: false, bullets: ['Fixed bugs in the dashboard'] }],
    achievements: ['Won college hackathon 2024'],
  });

describe('builder validation', () => {
  it('accepts a complete resume', () => expect(validateBuilderComplete(full(), new Date('2026-11-27'))).toEqual({}));
  it('reports every missing required part', () => {
    const f = validateBuilderComplete(emptyBuilderData(), new Date('2026-11-27'));
    expect(Object.keys(f)).toEqual(expect.arrayContaining(['personal.fullName', 'personal.email', 'personal.phone', 'education', 'skills', 'projects']));
  });
  it('needs at least 3 skills and one project or experience', () => {
    const d = full();
    d.skills = [{ category: '', items: ['JS', 'Python'] }];
    expect(validateBuilderComplete(d)['skills']).toBeTruthy();
    const d2 = full();
    d2.projects = [];
    d2.experience = [];
    expect(validateBuilderComplete(d2)['projects']).toBeTruthy();
    d2.noExperience = true;
    d2.projects = [{ title: 'X', techStack: [], description: 'Desc', link: '' }];
    expect(validateBuilderComplete(d2)).toEqual({});
  });
  it('validates dates and graduation year', () => {
    const d = full();
    d.education[0]!.endYear = '1970';
    expect(validateBuilderComplete(d)['education.0.endYear']).toBeTruthy();
    const d2 = full();
    d2.experience[0]!.endDate = '';
    expect(validateBuilderComplete(d2)['experience.0.endDate']).toBeTruthy();
    d2.experience[0]!.current = true;
    expect(validateBuilderComplete(d2)['experience.0.endDate']).toBeUndefined();
  });
  it('compacts empty rows', () => {
    const d = full();
    d.skills.push({ category: '', items: ['', ''] });
    d.achievements.push('');
    const c = compactBuilderData(d);
    expect(c.skills).toHaveLength(1);
    expect(c.achievements).toHaveLength(1);
  });
});

describe('organisation placeholders', () => {
  it('swaps names out and back, longest first and case-insensitively', () => {
    const ph = makePlaceholders(full());
    const sent = ph.to('Interned at acme corp and studied at ABC Institute');
    expect(sent).not.toMatch(/acme|ABC Institute/i);
    expect(sent).toContain('[ORG1]');
    expect(ph.back(sent)).toBe('Interned at Acme Corp and studied at ABC Institute');
  });
});

describe('AI polish evaluation', () => {
  const input = {
    education: [{ degree: 'B.Tech', field: 'Computer Science', graduationYear: '2027' }],
    skills: [{ category: '', items: ['React', 'Node.js'] }],
    projects: [{ index: 0, title: 'Chatly', techStack: ['React'], description: 'chat app for 500 users with React' }],
    experience: [{ index: 0, role: 'Intern', organisation: '[ORG1]', bullets: ['fixed bugs at [ORG1]'] }],
    achievements: ['Won hackathon 2024'],
  };
  const facts = buildFactSource(['B.Tech Computer Science 2027', 'React Node.js', 'Chatly React chat app for 500 users with React', 'Intern [ORG1] fixed bugs at [ORG1]', 'Won hackathon 2024'], ['[ORG1]']);

  it('accepts faithful output', () => {
    const r = evaluatePolish(
      { summary: 'Computer Science student skilled in React and Node.js.', projects: [{ index: 0, description: 'Built Chatly, a React chat app serving 500 users.' }], experience: [{ index: 0, bullets: ['Resolved bugs at [ORG1].'] }], achievements: ['Won a hackathon in 2024.'] },
      input,
      facts,
    );
    expect(r.violations).toEqual([]);
    expect(r.acceptedCount).toBe(4);
  });
  it('rejects invented tech/metrics and keeps the original for those items', () => {
    const r = evaluatePolish(
      { summary: 'Expert in React, Docker and Kubernetes.', projects: [{ index: 0, description: 'Built Chatly, boosting engagement by 40%.' }], experience: [{ index: 0, bullets: ['Resolved bugs at [ORG1].', 'Led a team of 5.'] }], achievements: ['Won a hackathon in 2024.'] },
      input,
      facts,
    );
    expect(r.accepted.summary).toBe('');
    expect(r.accepted.projects).toEqual({});
    expect(r.accepted.experience).toEqual({});
    expect(r.accepted.keptOriginal).toBe(2);
    expect(r.acceptedCount).toBe(1); // only the achievement
    expect(r.violations.length).toBe(3);
  });
});

describe('templates', () => {
  const names = ['classic', 'creative', 'modern', 'professional'] as const;
  it('render distinct layouts and fonts', () => {
    const out = names.map((n) => renderResumeHtml(full(), n));
    expect(new Set(out).size).toBe(4);
    expect(out[0]).toContain("'Lora'");
    expect(out[2]).toContain('grid-template-columns:62mm');
    expect(out[1]).toContain('linear-gradient');
    expect(out[3]).not.toContain('<svg');
    for (const html of out) expect(html).toContain('@page');
  });
  it('escapes all user text (XSS)', () => {
    const d = full();
    d.personal.fullName = '<script>alert(1)</script>';
    d.summary = '"><img src=x onerror=alert(1)>';
    d.projects[0]!.description = '<b onmouseover=alert(1)>x</b>';
    d.personal.links = [{ label: 'x', url: 'javascript:alert(1)' }];
    for (const n of names) {
      const html = renderResumeHtml(d, n);
      expect(html).not.toContain('<script>alert');
      expect(html).not.toMatch(/<img src=x/);
      expect(html).not.toMatch(/<b onmouseover/);
      expect(html).not.toContain('javascript:');
    }
  });
});
