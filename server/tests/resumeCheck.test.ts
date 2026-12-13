import { describe, it, expect } from 'vitest';
import { checkResume } from '../src/services/resumeCheck.js';
import { mergeProjects, sameProject, titleFromDescription, filterToSource } from '../src/services/extractionService.js';
import { dailyLeft } from '../src/services/creditsService.js';

const RESUME = `Asha Rao
asha@example.com | +91 98765 43210 | github.com/asha

CAREER OBJECTIVE
B.Tech graduate looking for a backend developer role.

EDUCATION
B.Tech Computer Science, Pune University, 2020 - 2024, CGPA 8.4

TECHNICAL SKILLS
Python, Django, PostgreSQL, React, Docker

PROJECTS
Smart Attendance System | Python, OpenCV
Built a face recognition attendance tool used by 300 students. Reduced manual roll call by 90%.

Expense Tracker | React, Node.js
Created a budgeting app with charts and CSV export.

INTERNSHIPS
Backend Intern, Acme Pvt Ltd, Jun 2023 - Dec 2023`;

const INVOICE = `TAX INVOICE
Invoice No: INV-2024-0912      Invoice Date: 12/09/2024
Bill To: Rahul Mehta, 14 MG Road, Pune
GSTIN: 27AAACP1234F1ZV
Description            HSN/SAC     Qty     Rate      Amount
Website hosting        998314      1       12000     12000
Domain renewal         998315      1       1200      1200
Amount Due: Rs 13,200. Payment terms: 15 days from invoice date.
Thank you for your business. This is a computer generated invoice.`;

const CERTIFICATE = `CERTIFICATE OF COMPLETION
This is to certify that Rahul Mehta has successfully completed the online course
"Introduction to Machine Learning" of 40 hours duration, conducted between January 2024
and March 2024. Issued by Learnly Online Academy, Mumbai. Certificate ID 55A-9921.
Director of Studies. Date of issue: 02 April 2024. Verify at learnly.example.com/verify.`;

const QUESTION_PAPER = `END SEMESTER EXAMINATION 2024
Subject: Data Structures          Max Marks: 70        Time Allowed: 3 Hours
Attempt any five questions. All questions carry equal marks.
Q1. Define a stack and write the algorithm for push and pop operations.
Q2. Explain the difference between a singly linked list and a doubly linked list.
Q3. Write a program to implement binary search and state its time complexity.
Q4. What is a binary search tree? Insert the following keys and draw the tree.`;

describe('checkResume', () => {
  it('accepts a normal resume', () => {
    expect(checkResume(RESUME).isResume).toBe(true);
  });
  it('accepts a plain resume with no contact block', () => {
    const plain = RESUME.replace('asha@example.com | +91 98765 43210 | github.com/asha', '');
    expect(checkResume(plain).isResume).toBe(true);
  });
  it('rejects an invoice', () => expect(checkResume(INVOICE).isResume).toBe(false));
  it('rejects a certificate', () => expect(checkResume(CERTIFICATE).isResume).toBe(false));
  it('rejects a question paper', () => expect(checkResume(QUESTION_PAPER).isResume).toBe(false));
  it('rejects a near-empty file', () => expect(checkResume('Hello world').isResume).toBe(false));
  it('gives a reason', () => expect(checkResume(INVOICE).reasons.join(' ')).toContain('invoice'));
});

const p = (title: string, tech: string[], description: string) => ({ title, tech_stack: tech, description });

describe('project merging', () => {
  it('matches the same project written differently', () => {
    expect(sameProject('Smart Attendance System', 'smart attendance system')).toBe(true);
    expect(sameProject('Expense Tracker App', 'Expense Tracker')).toBe(true);
    expect(sameProject('Expense Tracker', 'Chat Application')).toBe(false);
  });
  it('keeps the fuller title, description and both tech lists', () => {
    const mine = [p('Expense Tracker', ['React'], 'Short note.')];
    const ai = [p('Expense Tracker App', ['Node.js'], 'A much longer description of the same project with charts.')];
    const out = mergeProjects(mine, ai);
    expect(out).toHaveLength(1);
    expect(out[0]!.title).toBe('Expense Tracker App');
    expect(out[0]!.description).toContain('charts');
    expect(out[0]!.tech_stack).toEqual(expect.arrayContaining(['React', 'Node.js']));
  });
  it('never drops a project only one side found', () => {
    const mine = [p('Portfolio Site', ['HTML'], 'Personal site.')];
    const ai = [p('Expense Tracker', ['React'], 'Budget app.'), p('Chat App', ['Socket.IO'], 'Realtime chat.')];
    const out = mergeProjects(mine, ai);
    expect(out.map((x) => x.title).sort()).toEqual(['Chat App', 'Expense Tracker', 'Portfolio Site']);
  });
  it('falls back to either side when the other is empty', () => {
    const mine = [p('A', [], 'a')];
    expect(mergeProjects(mine, [])).toEqual(mine);
    expect(mergeProjects([], mine)).toEqual(mine);
  });
  it('builds a title from the description when there is none', () => {
    expect(titleFromDescription(p('', [], 'Built a face recognition attendance tool. Saved time.'))).toBe('Built a face recognition attendance tool');
    expect(titleFromDescription(p('', ['React', 'Node'], ''))).toBe('React and Node project');
  });
});

describe('filterToSource keeps grounded text', () => {
  const source = 'Smart Attendance System. Built a face recognition attendance tool used by 300 students. Reduced manual roll call by 90%.';
  it('keeps a title that only differs in spacing or case', () => {
    const out = filterToSource({ skills: [], projects: [{ title: 'smart attendance  system', tech_stack: [], description: '' }] }, source);
    expect(out.projects).toHaveLength(1);
  });
  it('keeps the grounded sentences instead of blanking the description', () => {
    const out = filterToSource(
      { skills: [], projects: [{ title: 'Smart Attendance System', tech_stack: [], description: 'Built a face recognition attendance tool used by 300 students. Won a national innovation award in Berlin.' }] },
      source,
    );
    expect(out.projects[0]!.description).toContain('face recognition');
    expect(out.projects[0]!.description).not.toContain('Berlin');
  });
  it('drops a project that is not in the resume at all', () => {
    const out = filterToSource({ skills: [], projects: [{ title: 'Blockchain Voting Portal', tech_stack: [], description: 'x' }] }, source);
    expect(out.projects).toHaveLength(0);
  });
});

describe('daily credit allowance', () => {
  it('gives the full allowance on a new day', () => {
    expect(dailyLeft(45, '2026-12-05', '2026-12-06')).toEqual({ used: 0, left: 50, limit: 50 });
  });
  it('never carries unused credits over', () => {
    expect(dailyLeft(0, '2026-12-05', '2026-12-06').left).toBe(50);
    expect(dailyLeft(0, null, '2026-12-06').left).toBe(50);
  });
  it('counts what was spent today', () => {
    expect(dailyLeft(20, '2026-12-06', '2026-12-06')).toEqual({ used: 20, left: 30, limit: 50 });
  });
  it('never goes below zero', () => {
    expect(dailyLeft(70, '2026-12-06', '2026-12-06').left).toBe(0);
  });
});
