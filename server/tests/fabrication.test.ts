import { describe, it, expect } from 'vitest';
import { buildFactSource, findFabrications } from '../src/services/fabricationCheck.js';

const src = buildFactSource(
  ['Skills: React, Node.js, MongoDB', 'Chatly chat app built with React and Socket.io supporting 500 users', 'Intern at [ORG1] from June 2024 to August 2024', 'B.Tech Computer Science 2027'],
  ['[ORG1]'],
);

describe('no-fabrication check', () => {
  it('accepts a faithful rewrite', () => {
    expect(findFabrications('Built a real-time chat app using React and Socket.io for 500 users.', src, { checkProperNouns: true })).toEqual([]);
    expect(findFabrications('Interned at [ORG1] between June 2024 and August 2024.', src)).toEqual([]);
  });
  it('catches invented technologies', () => {
    expect(findFabrications('Built the app with React and Kubernetes.', src)).toEqual(['technology "Kubernetes" is not in the input']);
  });
  it('catches invented numbers, percentages and dates', () => {
    expect(findFabrications('Improved performance by 40% for 10,000 users.', src).length).toBe(2);
    expect(findFabrications('Worked there in March 2023.', src)).toContain('date "March" is not in the input');
    expect(findFabrications('Served 500 users.', src)).toEqual([]);
  });
  it('catches invented organisations', () => {
    expect(findFabrications('Worked at [ORG2] on the chat app.', src)).toEqual(['organisation "[ORG2]" is not in the input']);
  });
  it('catches invented proper nouns in rewrites (not in summaries)', () => {
    expect(findFabrications('Won an award from Google for the chat app.', src, { checkProperNouns: true }).join()).toMatch(/Google/);
    expect(findFabrications('Delivered the Chatly app.', src, { checkProperNouns: true })).toEqual([]);
  });
  it('does not treat the word "may" as a date', () => {
    expect(findFabrications('Skills that may help in React work.', src)).toEqual([]);
  });
});
