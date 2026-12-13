import { describe, it, expect } from 'vitest';
import { putMatchedSkillsFirst } from '../src/services/builderService.js';
import { builderDataSchema } from '../src/schemas/builder.js';
import { roundsForCategory } from '../src/services/interviewService.js';
import {
  parseExperience, detectWorkMode, detectEmploymentType, parseLocation, remoteScope, extractSkills, roleMatch, assignRole,
  fingerprintOf, looksSame, normalizeJob, htmlToText, formatSalary, parseDate, safeUrl, isSeniorTitle, type RawJob,
} from '../src/discovery/normalize.js';
import { nearbyPlaces, findPlace, placesInText, suggestPlaces } from '../src/discovery/places.js';
import { evaluate, experienceFit, type Criteria, type JobForMatch } from '../src/discovery/matching.js';
import { CONNECTORS, parseFeed, type SourceRow } from '../src/discovery/connectors.js';
import { parseRobots, robotsAllows } from '../src/discovery/http.js';
import { buildSiteLinks } from '../src/discovery/siteLinks.js';
import { nextRunAfter } from '../src/discovery/runner.js';
import { searchSchema, prefilterPatterns, freshnessOf, careersUrl, browseSchema } from '../src/discovery/service.js';

/* ------------------------------------------------------------------ unrelated tests that lived in this file */

describe('tailored skills order', () => {
  it('moves matched skills first and never adds or removes any', () => {
    const d = builderDataSchema.parse({ skills: [{ category: 'Tech', items: ['HTML', 'SQL', 'Node.js', 'React'] }] });
    const out = putMatchedSkillsFirst(d, ['react', 'SQL', 'Docker']);
    expect(out.skills[0]!.items).toEqual(['SQL', 'React', 'HTML', 'Node.js']);
    expect([...out.skills[0]!.items].sort()).toEqual([...d.skills[0]!.items].sort());
  });
});

describe('rounds by role type', () => {
  it('gives IT roles the rounds they asked for and other roles one role interview', () => {
    expect(roundsForCategory('technical', ['hr', 'aptitude', 'technical'])).toEqual(['aptitude', 'technical', 'hr']);
    expect(roundsForCategory('technical', ['hr'])).toEqual(['hr']);
    expect(roundsForCategory('non_technical', ['aptitude', 'technical', 'hr'])).toEqual(['technical']);
  });
});

/* ------------------------------------------------------------------ normalisation */

describe('experience parsing', () => {
  it('reads ranges, minimums and fresher wording', () => {
    expect(parseExperience('We need 2-4 years of experience in React')).toEqual({ min: 2, max: 4 });
    expect(parseExperience('3+ years building APIs')).toEqual({ min: 3, max: null });
    expect(parseExperience('Minimum 5 yrs in sales')).toEqual({ min: 5, max: null });
    expect(parseExperience('4 years of relevant experience')).toEqual({ min: 4, max: null });
    expect(parseExperience('Freshers can apply')).toEqual({ min: 0, max: 1 });
  });
  it('does not invent experience', () => {
    expect(parseExperience('Founded 10 years ago, we build payments.')).toBeNull();
    expect(parseExperience('A great team in Pune')).toBeNull();
    expect(parseExperience('Bachelor graduate in computer science')).toBeNull();
  });
});

describe('work mode', () => {
  const base = { title: 'Backend Engineer', location: 'Bengaluru', description: '' };
  it('uses the source value first', () => expect(detectWorkMode({ ...base, workMode: 'hybrid' })).toBe('hybrid'));
  it('reads title and location', () => {
    expect(detectWorkMode({ ...base, location: 'Remote - India' })).toBe('remote');
    expect(detectWorkMode({ ...base, title: 'Backend Engineer (Hybrid)' })).toBe('hybrid');
    expect(detectWorkMode({ ...base, location: 'Pune (On-site)' })).toBe('onsite');
  });
  it('ignores "hybrid cloud" and similar non-arrangements', () => {
    expect(detectWorkMode({ ...base, description: 'You will build hybrid cloud systems for remote teams.' })).toBe('unknown');
  });
  it('never calls a job remote because its location is missing', () => {
    expect(detectWorkMode({ ...base, location: '' })).toBe('unknown');
  });
  it('remote-only boards are remote', () => expect(detectWorkMode({ ...base, remoteBoard: true })).toBe('remote'));
});

describe('senior titles', () => {
  it('level numbers count as senior, plain titles do not', () => {
    for (const t of ['SDE 2', 'Data Engineer (SDE 2)', 'Software Development Engineer 3, AI', 'Backend Engineer II', 'SDE-III']) expect(isSeniorTitle(t)).toBe(true);
    for (const t of ['Associate SDE', 'Software Engineer', 'Engineer Intern', 'Web3 Developer', 'Python Developer']) expect(isSeniorTitle(t)).toBe(false);
  });
});

describe('employment type', () => {
  it('maps source words and titles', () => {
    expect(detectEmploymentType('full time', 'Engineer')).toBe('full_time');
    expect(detectEmploymentType('FullTime', 'Engineer')).toBe('full_time');
    expect(detectEmploymentType('Intern', 'Engineer')).toBe('internship');
    expect(detectEmploymentType(null, 'Data Analyst Intern')).toBe('internship');
    expect(detectEmploymentType('contract', 'Engineer')).toBe('contract');
    expect(detectEmploymentType(null, 'Engineer')).toBe('unknown');
  });
});

describe('location', () => {
  it('finds Indian cities and spellings', () => {
    const l = parseLocation('Bangalore, Karnataka');
    expect(l.city).toBe('Bengaluru');
    expect(l.country).toBe('India');
    expect(l.lat).toBeCloseTo(12.97, 1);
    expect(parseLocation('Gurgaon / Mumbai').cities).toEqual(['Gurugram', 'Mumbai']);
    expect(parseLocation('Navi Mumbai').cities).toEqual(['Navi Mumbai']);
  });
  it('knows foreign locations are not India', () => {
    const l = parseLocation('London, United Kingdom');
    expect(l.city).toBeNull();
    expect(l.country).toBe('United Kingdom');
  });
  it('remote eligibility is never assumed', () => {
    expect(remoteScope('India').scope).toBe('india');
    expect(remoteScope('Worldwide').scope).toBe('worldwide');
    expect(remoteScope('APAC').scope).toBe('region');
    expect(remoteScope('USA only').scope).toBe('restricted');
    expect(remoteScope('Europe').scope).toBe('restricted');
    expect(remoteScope('').scope).toBe('unknown');
    expect(remoteScope('Remote').scope).toBe('unknown');
  });
});

describe('nearby cities', () => {
  it('Ahmedabad within 30 km includes Gandhinagar, Sanand and Kalol, not all of Gujarat', () => {
    const near = nearbyPlaces(findPlace('Ahmedabad')!, 30).map((p) => p.name);
    expect(near).toEqual(expect.arrayContaining(['Gandhinagar', 'Sanand', 'Kalol']));
    expect(near).not.toContain('Surat');
    expect(near).not.toContain('Vadodara');
    expect(near).not.toContain('Ahmedabad');
  });
  it('radius 0 means no nearby cities', () => expect(nearbyPlaces(findPlace('Pune')!, 0)).toEqual([]));
  it('suggests cities by prefix and spelling', () => {
    expect(suggestPlaces('ahme').map((p) => p.name)).toContain('Ahmedabad');
    expect(suggestPlaces('bangal').map((p) => p.name)).toContain('Bengaluru');
    expect(placesInText('Offices: Noida and Greater Noida').map((p) => p.name)).toEqual(['Noida', 'Greater Noida']);
  });
});

describe('skills from postings', () => {
  it('splits required from nice-to-have and drops generic soft skills', () => {
    const s = extractSkills('Full Stack Developer', 'Must know React, Node.js and MongoDB. Strong communication skills.\nNice to have: Docker, AWS');
    expect(s.required).toEqual(expect.arrayContaining(['React', 'Node.js', 'MongoDB']));
    expect(s.required).not.toContain('Communication Skills');
    expect(s.preferred).toEqual(expect.arrayContaining(['Docker', 'AWS']));
    expect(s.required).not.toContain('Docker');
  });
  it('counts short ambiguous names only in lists or titles', () => {
    expect(extractSkills('Engineer', 'Go beyond what is expected.').required).not.toContain('Go');
    expect(extractSkills('Engineer', 'Skills: Python, Go, SQL').required).toContain('Go');
    expect(extractSkills('MERN Developer', 'Experience with Express.js APIs').required).toContain('Express');
  });
});

describe('role matching', () => {
  const mern = { name: 'MERN Stack Developer', aliases: ['MERN Developer'] };
  const da = { name: 'Data Analyst', aliases: ['Analytics Analyst'] };
  const ml = { name: 'Machine Learning Engineer', aliases: ['ML Engineer'] };
  it('exact, alias and word-order matches', () => {
    expect(roleMatch('Senior MERN Stack Developer', mern)).toBe('exact');
    expect(roleMatch('MERN Developer (Remote)', mern)).toBe('alias');
    expect(roleMatch('Engineer, Machine Learning', ml)).toBe('tokens');
    expect(roleMatch('Machine Learning Developer', ml)).toBe('exact'); // developer and engineer are the same word here
  });
  it('does not treat vaguely similar titles as the same', () => {
    expect(roleMatch('Data Engineer', da)).toBeNull();
    expect(roleMatch('Business Analyst', da)).toBeNull();
    expect(roleMatch('Full Stack Developer', mern)).toBeNull();
  });
  it('assigns the most specific catalogue role', () => {
    const roles = [{ id: 1, name: 'Software Engineer', aliases: [] }, { id: 2, name: 'Software Engineering Intern', aliases: ['Software Engineer Intern'] }];
    expect(assignRole('Software Engineer Intern', roles)).toBe(2);
    expect(assignRole('Software Engineer II', roles)).toBe(1);
    expect(assignRole('Barista', roles)).toBeNull();
  });
});

describe('text, salary, dates, links', () => {
  it('turns escaped HTML into readable text', () => {
    expect(htmlToText('&lt;p&gt;Hello &amp;amp; welcome&lt;/p&gt;&lt;ul&gt;&lt;li&gt;React&lt;/li&gt;&lt;/ul&gt;')).toBe('Hello & welcome\n\n• React');
  });
  it('formats INR as LPA and other currencies plainly', () => {
    expect(formatSalary(600000, 900000, 'INR', 'year')).toBe('₹6–9 LPA');
    expect(formatSalary(50000, null, 'USD', 'per-year')).toBe('$50,000 / year');
    expect(formatSalary(null, null, 'INR', null)).toBeNull();
  });
  it('rejects future and nonsense dates', () => {
    expect(parseDate('2026-01-01T00:00:00Z')).toBeInstanceOf(Date);
    expect(parseDate('not a date')).toBeNull();
    expect(parseDate(Date.now() + 10 * 86_400_000)).toBeNull();
  });
  it('accepts only http(s) links', () => {
    expect(safeUrl('javascript:alert(1)')).toBeNull();
    expect(safeUrl('https://jobs.lever.co/x/1')).toBe('https://jobs.lever.co/x/1');
  });
});

describe('duplicates', () => {
  const a = { company: 'Acme Technologies Pvt Ltd', title: 'Backend Engineer', workMode: 'onsite' as const, city: 'Pune', location: 'Pune' };
  it('same company, title and city give the same fingerprint', () => {
    expect(fingerprintOf(a)).toBe(fingerprintOf({ ...a, company: 'ACME' }));
    expect(fingerprintOf(a)).not.toBe(fingerprintOf({ ...a, city: 'Mumbai', location: 'Mumbai' }));
    expect(fingerprintOf(a)).not.toBe(fingerprintOf({ ...a, title: 'Frontend Engineer' }));
  });
  it('different texts under one title are kept apart', () => {
    const long1 = 'payments '.repeat(10) + 'We build card processing in Go and Kafka for merchants across India with strict latency budgets and on-call duty. '.repeat(5);
    const long2 = 'logistics '.repeat(10) + 'Own warehouse routing models using Python, OR-tools and dashboards for city operations teams every week. '.repeat(5);
    expect(looksSame(long1, long1)).toBe(true);
    expect(looksSame(long1, long2)).toBe(false);
    expect(looksSame('short excerpt', long2)).toBe(true);
  });
});

describe('normalizeJob', () => {
  const raw: RawJob = { sourceJobId: '9', title: 'React Developer', company: 'Acme', descriptionText: 'Hybrid working model. 1-3 years of experience with React and TypeScript.', location: 'Ahmedabad, Gujarat', applyUrl: 'https://jobs.example.com/9', sourceUrl: 'https://jobs.example.com/9' };
  it('fills what the posting says and nothing more', () => {
    const j = normalizeJob(raw, [{ id: 7, name: 'React Developer', aliases: [] }])!;
    expect(j).toMatchObject({ city: 'Ahmedabad', country: 'India', workMode: 'hybrid', expMin: 1, expMax: 3, roleId: 7, employmentType: 'unknown', salaryText: null, postedAt: null });
    expect(j.skills).toEqual(expect.arrayContaining(['React', 'TypeScript']));
  });
  it('drops listings without a safe link', () => {
    expect(normalizeJob({ ...raw, applyUrl: 'javascript:x', sourceUrl: '' }, [])).toBeNull();
  });
  it('only keeps real LinkedIn job links', () => {
    expect(normalizeJob({ ...raw, linkedinUrl: 'https://www.linkedin.com/jobs/view/123' }, [])!.linkedinUrl).toBe('https://www.linkedin.com/jobs/view/123');
    expect(normalizeJob({ ...raw, linkedinUrl: 'https://evil.example.com/jobs/view/1' }, [])!.linkedinUrl).toBeNull();
  });
});

/* ------------------------------------------------------------------ matching */

const job = (o: Partial<JobForMatch> = {}): JobForMatch => ({
  title: 'MERN Stack Developer', cities: ['Ahmedabad'], city: 'Ahmedabad', lat: 23.0225, lon: 72.5714, work_mode: 'onsite', remote_scope: null,
  employment_type: 'full_time', exp_min: 1, exp_max: 3, skills: ['React', 'Node.js', 'MongoDB', 'Express', 'REST API'], preferred_skills: [], ...o,
});
const crit = (o: Partial<Criteria> = {}): Criteria => ({
  role: { name: 'MERN Stack Developer', aliases: ['MERN Developer'] }, skills: ['React', 'nodejs', 'MongoDB', 'JavaScript'], experience: ['1-3'], employmentTypes: [],
  modes: ['onsite', 'hybrid'], center: { name: 'Ahmedabad', lat: 23.0225, lon: 72.5714 }, radiusKm: 30, places: ['Ahmedabad', 'Gandhinagar', 'Sanand'], includeRestrictedRemote: false, ...o,
});

describe('matching', () => {
  it('scores and explains', () => {
    const e = evaluate(job(), crit());
    expect(e.include).toBe(true);
    if (!e.include) return;
    expect(e.explanation.skills.matched).toEqual(['React', 'Node.js', 'MongoDB']);
    expect(e.explanation.skills.missing).toEqual(['Express', 'REST API']);
    expect(e.explanation.summary).toContain('not found in your uploaded resume');
    expect(e.explanation.score).toBeGreaterThan(60);
    expect(e.explanation.score).toBeLessThan(100);
  });
  it('alias titles match, unrelated titles do not', () => {
    expect(evaluate(job({ title: 'MERN Developer' }), crit()).include).toBe(true);
    expect(evaluate(job({ title: 'Data Engineer' }), crit()).include).toBe(false);
  });
  it('nearby cities count, far cities do not', () => {
    const near = evaluate(job({ cities: ['Gandhinagar'], city: 'Gandhinagar', lat: 23.2156, lon: 72.6369 }), crit());
    expect(near.include && near.explanation.location.status).toBe('nearby');
    expect(evaluate(job({ cities: ['Surat'], city: 'Surat', lat: 21.17, lon: 72.83 }), crit()).include).toBe(false);
    expect(evaluate(job({ cities: ['Gandhinagar'], city: 'Gandhinagar' }), crit({ places: ['Ahmedabad'] })).include).toBe(false);
  });
  it('work modes filter; unknown mode is kept apart', () => {
    expect(evaluate(job({ work_mode: 'remote', remote_scope: 'india' }), crit()).include).toBe(false);
    const r = evaluate(job({ work_mode: 'remote', remote_scope: 'india', cities: [], city: null }), crit({ modes: ['remote'] }));
    expect(r.include).toBe(true);
    const u = evaluate(job({ work_mode: 'unknown' }), crit());
    expect(u.include && u.modeUnknown).toBe(true);
  });
  it('remote jobs closed to India are hidden unless asked for', () => {
    const j = job({ work_mode: 'remote', remote_scope: 'restricted', cities: [], city: null });
    expect(evaluate(j, crit({ modes: ['remote'] })).include).toBe(false);
    expect(evaluate(j, crit({ modes: ['remote'], includeRestrictedRemote: true })).include).toBe(true);
  });
  it('experience ranges overlap; unknown is "not specified", never fresher-friendly', () => {
    expect(experienceFit(job({ exp_min: 3, exp_max: 5 }), ['0-1'])).toBe('no');
    expect(experienceFit(job({ exp_min: 3, exp_max: null }), ['3-5'])).toBe('fits');
    expect(experienceFit(job({ exp_min: null, exp_max: null }), ['fresher'])).toBe('not_specified');
    expect(experienceFit(job({ title: 'Senior MERN Stack Developer', exp_min: null, exp_max: null }), ['fresher', '0-1'])).toBe('no');
    // Internships count as Fresher, and only as Fresher.
    expect(experienceFit(job({ employment_type: 'internship' }), ['fresher'])).toBe('internship');
    expect(experienceFit(job({ employment_type: 'internship' }), ['0-1', '1-3'])).toBe('no');
    expect(experienceFit(job(), ['any'])).toBe('any');
  });
  it('employment type filter', () => {
    expect(evaluate(job({ employment_type: 'contract' }), crit({ employmentTypes: ['full_time'] })).include).toBe(false);
    expect(evaluate(job({ employment_type: 'unknown' }), crit({ employmentTypes: ['full_time'] })).include).toBe(true);
    expect(evaluate(job({ employment_type: 'freelance' }), crit({ employmentTypes: ['contract', 'freelance'] })).include).toBe(true);
    // An internship is decided by the Fresher level, not by the job type chips.
    expect(evaluate(job({ title: 'MERN Stack Developer Intern', employment_type: 'internship' }), crit({ employmentTypes: ['full_time'], experience: ['fresher'] })).include).toBe(true);
  });
  it('no fabricated score without skills on either side', () => {
    const noUser = evaluate(job(), crit({ skills: [] }));
    expect(noUser.include && noUser.explanation.score).toBeNull();
    const noJob = evaluate(job({ skills: [] }), crit());
    expect(noJob.include && noJob.explanation.score).toBeNull();
  });
  it('unknown parts are left out, not counted as a perfect match', () => {
    const known = evaluate(job(), crit({ skills: ['React'] }));
    const unknownExp = evaluate(job({ exp_min: null, exp_max: null }), crit({ skills: ['React'] }));
    // Leaving experience out makes the weak skills part weigh more, so the score drops.
    expect(known.include && unknownExp.include && unknownExp.explanation.score! < known.explanation.score!).toBe(true);
  });
});

/* ------------------------------------------------------------------ connectors (mocked responses, never shown as live jobs) */

const src = (o: Partial<SourceRow>): SourceRow => ({ id: 1, kind: 'greenhouse', name: 'Acme', identifier: 'acme', company: 'Acme', enabled: true, last_success_at: null, ...o });
const fake = (body: unknown, status = 200) => (async () => ({ ok: status < 400, status, json: async () => body, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) })) as unknown as typeof fetch;

describe('connectors', () => {
  it('Greenhouse', async () => {
    const jobs = await CONNECTORS.greenhouse.fetch(src({}), fake({ jobs: [{ id: 5, title: 'SDE', absolute_url: 'https://job-boards.greenhouse.io/acme/jobs/5', location: { name: 'Pune' }, content: '&lt;p&gt;Hi&lt;/p&gt;', first_published: '2026-11-01T00:00:00Z' }] }));
    expect(jobs[0]).toMatchObject({ sourceJobId: '5', title: 'SDE', company: 'Acme', location: 'Pune', applyUrl: 'https://job-boards.greenhouse.io/acme/jobs/5' });
  });
  it('Lever keeps its work mode and commitment', async () => {
    const jobs = await CONNECTORS.lever.fetch(src({ kind: 'lever' }), fake([{ id: 'x', text: 'Backend Engineer', hostedUrl: 'https://jobs.lever.co/acme/x', applyUrl: 'https://jobs.lever.co/acme/x/apply', workplaceType: 'hybrid', categories: { location: 'Bengaluru', commitment: 'Full Time' }, descriptionPlain: 'Build APIs', createdAt: 1764547200000 }]));
    expect(jobs[0]).toMatchObject({ workMode: 'hybrid', employmentType: 'Full Time', applyUrl: 'https://jobs.lever.co/acme/x/apply' });
  });
  it('Ashby skips unlisted jobs', async () => {
    const jobs = await CONNECTORS.ashby.fetch(src({ kind: 'ashby' }), fake({ jobs: [
      { id: 'a', title: 'ML Engineer', jobUrl: 'https://jobs.ashbyhq.com/acme/a', workplaceType: 'Remote', employmentType: 'FullTime', isListed: true, location: 'India' },
      { id: 'b', title: 'Hidden', jobUrl: 'https://jobs.ashbyhq.com/acme/b', isListed: false },
    ] }));
    expect(jobs.map((j) => j.sourceJobId)).toEqual(['a']);
    expect(jobs[0]!.workMode).toBe('remote');
  });
  it('SmartRecruiters reads the India list, then each new job description once', async () => {
    const calls: string[] = [];
    const list = { totalFound: 1, content: [{ id: '600', name: 'Sales Manager ', releasedDate: '2026-12-10T14:27:23Z', company: { name: 'ACME' },
      location: { city: 'Hyderabad', region: 'TS', country: 'in', remote: false, hybrid: false, fullLocation: 'Hyderabad, TS, India' },
      typeOfEmployment: { label: 'Full-time' }, customField: [{ fieldLabel: 'Work Mandate', valueLabel: 'Work from Office - 5 Days' }] }] };
    const detail = { active: true, postingUrl: 'https://jobs.smartrecruiters.com/ACME/600-sales-manager', applyUrl: 'https://jobs.smartrecruiters.com/ACME/600-sales-manager?oga=true',
      jobAd: { sections: { jobDescription: { title: 'Job Description', text: '<p>Grow restaurant partners. 2+ years in field sales.</p>' } } } };
    const f = (async (u: string) => { calls.push(u); const body = u.includes('/postings/600') ? detail : list; return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) }; }) as unknown as typeof fetch;
    const s = src({ kind: 'smartrecruiters', identifier: 'AcmeSR' });
    const jobs = await CONNECTORS.smartrecruiters.fetch(s, f);
    expect(calls[0]).toContain('/companies/AcmeSR/postings?country=in');
    expect(jobs[0]).toMatchObject({ sourceJobId: '600', title: 'Sales Manager', company: 'Acme', workMode: 'onsite', employmentType: 'Full-time', location: 'Hyderabad, TS, India', applyUrl: 'https://jobs.smartrecruiters.com/ACME/600-sales-manager' });
    expect(jobs[0]!.descriptionHtml).toContain('field sales');
    calls.length = 0;
    await CONNECTORS.smartrecruiters.fetch(s, f);
    expect(calls.filter((u) => u.includes('/postings/600'))).toHaveLength(0);
  });
  it('Workable keeps remote jobs and the apply link', async () => {
    const jobs = await CONNECTORS.workable.fetch(src({ kind: 'workable', company: null }), fake({ name: 'Acme Labs', jobs: [{ title: 'Support Executive', shortcode: 'AB12', telecommuting: true, employment_type: 'Full-time', country: 'India', city: '', state: '',
      shortlink: 'https://apply.workable.com/j/AB12', application_url: 'https://apply.workable.com/j/AB12/apply', published_on: '2026-12-01', description: '<p>Help customers</p>', locations: [{ country: 'India', city: 'Pune', hidden: false }] }] }));
    expect(jobs[0]).toMatchObject({ sourceJobId: 'AB12', company: 'Acme Labs', workMode: 'remote', location: 'India', extraLocations: ['Pune, India'], applyUrl: 'https://apply.workable.com/j/AB12/apply' });
  });
  it('Remotive and Jobicy are remote boards with regions', async () => {
    const r = await CONNECTORS.remotive.fetch(src({ kind: 'remotive', identifier: '' }), fake({ jobs: [{ id: 1, url: 'https://remotive.com/remote-jobs/x-1', title: 'Dev', company_name: 'Z', candidate_required_location: 'USA', publication_date: '2026-12-07T01:10:52' }] }));
    expect(r[0]).toMatchObject({ remoteBoard: true, remoteRegion: 'USA', postedAt: '2026-12-07T01:10:52Z' });
    const j = await CONNECTORS.jobicy.fetch(src({ kind: 'jobicy', identifier: '' }), fake({ jobs: [{ id: 2, url: 'https://jobicy.com/jobs/2', jobTitle: 'QA &amp; Test', jobGeo: 'Anywhere', annualSalaryMin: 50000, salaryCurrency: 'USD' }] }));
    expect(j[0]).toMatchObject({ title: 'QA & Test', remoteRegion: 'Anywhere', salary: { min: 50000, currency: 'USD' } });
  });
  it('a failing source throws a clear error instead of crashing', async () => {
    await expect(CONNECTORS.greenhouse.fetch(src({}), fake({}, 404))).rejects.toThrow(/Not found/);
    await expect(CONNECTORS.greenhouse.fetch(src({}), fake({ nope: 1 }))).rejects.toThrow(/Unexpected/);
    expect(Object.keys(CONNECTORS)).not.toContain('adzuna');
    expect(Object.keys(CONNECTORS)).not.toContain('jsearch');
  });
  it('RSS and Atom feeds', () => {
    const rss = '<rss><channel><item><title>Backend Developer at Acme</title><link>https://acme.example/jobs/1</link><guid>j1</guid><description><![CDATA[<p>Node.js</p>]]></description><pubDate>Mon, 01 Dec 2026 10:00:00 GMT</pubDate></item></channel></rss>';
    expect(parseFeed(rss, { company: null, name: 'Feed' })[0]).toMatchObject({ sourceJobId: 'j1', title: 'Backend Developer', company: 'Acme', applyUrl: 'https://acme.example/jobs/1' });
    const atom = '<feed><entry><title>Analyst</title><link rel="alternate" href="https://x.example/a"/><id>a1</id><summary>SQL</summary></entry></feed>';
    expect(parseFeed(atom, { company: 'X Co', name: 'X' })[0]).toMatchObject({ sourceJobId: 'a1', company: 'X Co', applyUrl: 'https://x.example/a' });
  });
  it('identifiers are validated per kind', () => {
    expect(CONNECTORS.greenhouse.checkIdentifier('groww')).toBeNull();
    expect(CONNECTORS.greenhouse.checkIdentifier('../etc')).not.toBeNull();
    expect(CONNECTORS.rss.checkIdentifier('http://insecure.example/feed')).not.toBeNull();
  });
});

describe('robots.txt', () => {
  const rules = parseRobots('User-agent: *\nDisallow: /private\nAllow: /private/jobs\n\nUser-agent: Googlebot\nDisallow: /');
  it('applies the longest matching rule for *', () => {
    expect(robotsAllows(rules, '/feed.xml')).toBe(true);
    expect(robotsAllows(rules, '/private/x')).toBe(false);
    expect(robotsAllows(rules, '/private/jobs/feed')).toBe(true);
  });
});

/* ------------------------------------------------------------------ search input, links, schedule */

describe('search input', () => {
  it('requires a role and a city (unless remote only)', () => {
    expect(searchSchema.safeParse({ city: 'Pune' }).success).toBe(false);
    expect(searchSchema.safeParse({ roleId: 1 }).success).toBe(false);
    expect(searchSchema.safeParse({ roleId: 1, modes: ['remote'] }).success).toBe(true);
    expect(searchSchema.safeParse({ roleText: 'MERN Developer', city: 'Ahmedabad', experience: ['0-1', '1-2'], modes: ['onsite', 'hybrid'] }).success).toBe(true);
    expect(searchSchema.safeParse({ roleId: 1, city: 'Pune', modes: [] }).success).toBe(false);
    expect(searchSchema.safeParse({ roleId: 1, city: 'Pune', extra: true }).success).toBe(false);
  });
  it('pre-filter words skip generic words and never carry LIKE wildcards', () => {
    expect(prefilterPatterns({ name: 'Node.js Developer', aliases: ['Node Engineer'] })).toEqual(['%node%']);
    expect(prefilterPatterns({ name: '100%_Dev', aliases: [] })).toEqual(['%100%', '%dev%']);
  });
  it('freshness labels', () => {
    const now = Date.now();
    expect(freshnessOf({ posted_at: new Date(now - 86_400_000), first_seen_at: new Date(now), last_updated_at: new Date(now) }, now)).toBe('new');
    expect(freshnessOf({ posted_at: new Date(now - 30 * 86_400_000), first_seen_at: new Date(now - 20 * 86_400_000), last_updated_at: new Date(now - 86_400_000) }, now)).toBe('updated');
    expect(freshnessOf({ posted_at: null, first_seen_at: new Date(now - 30 * 86_400_000), last_updated_at: new Date(now - 30 * 86_400_000) }, now)).toBeNull();
  });
});

describe('site search links', () => {
  it('open the same search on LinkedIn, Naukri and Internshala', () => {
    const l = Object.fromEntries(buildSiteLinks({ role: 'Django Developer', city: 'Pune', remoteOnly: false, internship: false }).map((x) => [x.site, x.url]));
    expect(new URL(l.linkedin!).searchParams.get('location')).toBe('Pune');
    expect(l.naukri).toBe('https://www.naukri.com/django-developer-jobs-in-pune');
    expect(buildSiteLinks({ role: 'ML', city: '', remoteOnly: false, internship: true })[2]!.url).toBe('https://internshala.com/internships/ml-internship/');
  });
  it('never lets input break out of the URL', () => {
    for (const x of buildSiteLinks({ role: 'a"><script>', city: '../../x?y#z', remoteOnly: false, internship: false })) {
      expect(() => new URL(x.url)).not.toThrow();
      expect(x.url).not.toMatch(/[<>"\s]/);
    }
  });
});

describe('twelve-hour schedule', () => {
  it('runs at 08:00 and 20:00 India time', () => {
    // 2026-12-08 05:00 IST = 2026-12-07 23:30 UTC -> next is 08:00 IST = 02:30 UTC
    expect(nextRunAfter(new Date('2026-12-07T23:30:00Z'), ['08:00', '20:00'], 'Asia/Kolkata').toISOString()).toBe('2026-12-08T02:30:00.000Z');
    // 12:00 IST -> 20:00 IST same day (14:30 UTC)
    expect(nextRunAfter(new Date('2026-12-08T06:30:00Z'), ['08:00', '20:00'], 'Asia/Kolkata').toISOString()).toBe('2026-12-08T14:30:00.000Z');
    // 21:00 IST -> 08:00 IST next day
    expect(nextRunAfter(new Date('2026-12-08T15:30:00Z'), ['08:00', '20:00'], 'Asia/Kolkata').toISOString()).toBe('2026-12-09T02:30:00.000Z');
  });
});

describe('only the chosen role is shown', () => {
  it('a Data Analyst search shows Data Analyst titles (and other names for it), nothing merely similar', () => {
    const c = crit({ role: { name: 'Data Analyst', aliases: ['MIS Analyst'] }, experience: [] });
    const show = (title: string) => evaluate(job({ title }), c).include;
    expect(show('Data Analyst')).toBe(true);
    expect(show('Senior Data Analyst')).toBe(true);
    expect(show('Data Analyst Intern')).toBe(true);
    expect(show('MIS Analyst')).toBe(true);
    expect(show('Data Scientist')).toBe(false);
    expect(show('Business Analyst')).toBe(false);
    expect(show('Analyst, Data Platform')).toBe(false);
  });
  it('an SWE intern search no longer pulls in other internships', () => {
    const c = crit({ role: { name: 'Software Engineering Intern', aliases: ['Software Engineer Intern'] }, experience: ['fresher'] });
    expect(evaluate(job({ title: 'Software Engineer Intern', employment_type: 'internship' }), c).include).toBe(true);
    expect(evaluate(job({ title: 'AI Researcher Intern', employment_type: 'internship' }), c).include).toBe(false);
    expect(prefilterPatterns({ name: 'Software Engineering Intern', aliases: [] })).not.toContain('%intern%');
  });
  it('old saved searches still load: old levels and job types are mapped, not refused', () => {
    const r = searchSchema.parse({ roleText: 'Data Analyst', city: 'Pune', experience: ['internship', '1-2', '2-3', '8+'], employmentTypes: ['internship', 'full_time', 'temporary'] });
    expect(r.experience).toEqual(['fresher', '1-3', '3-5']);
    expect(r.employmentTypes).toEqual(['full_time']);
  });
});

describe('rss feed address (server fetches it, so no internal targets)', () => {
  const check = CONNECTORS.rss.checkIdentifier;
  it('accepts a normal public https feed', () => {
    expect(check('https://jobs.example.com/feed.xml')).toBeNull();
  });
  it('refuses http, IP literals, internal names, ports and logins', () => {
    for (const bad of [
      'http://jobs.example.com/feed.xml',
      'https://169.254.169.254/latest/meta-data',
      'https://127.0.0.1/feed',
      'https://[::1]/feed',
      'https://db.internal/feed',
      'https://printer.local/feed',
      'https://jobs.example.com:8080/feed',
      'https://user:pw@jobs.example.com/feed',
    ]) expect(check(bad), bad).not.toBeNull();
  });
});

describe('browse view', () => {
  it('links each trusted company to its own public careers page', () => {
    expect(careersUrl('greenhouse', 'groww')).toBe('https://job-boards.greenhouse.io/groww');
    expect(careersUrl('lever', 'paytm')).toBe('https://jobs.lever.co/paytm');
    expect(careersUrl('smartrecruiters', 'Swiggy')).toBe('https://careers.smartrecruiters.com/Swiggy');
    expect(careersUrl('workable', 'acme')).toBe('https://apply.workable.com/acme/');
    expect(careersUrl('manual', '')).toBeNull();
    expect(careersUrl('lever', 'a/../b')).toBe('https://jobs.lever.co/a%2F..%2Fb');
  });
  it('validates the browse query', () => {
    expect(browseSchema.parse({})).toEqual({ company: '', page: 1 });
    expect(() => browseSchema.parse({ page: 0 })).toThrow();
    expect(() => browseSchema.parse({ company: 'x'.repeat(200) })).toThrow();
  });
});
