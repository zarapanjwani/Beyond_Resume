export const extractStructurePrompt = {
  system: `You read a whole resume (name and contact details are already removed) and list its SKILLS and PROJECTS as JSON.
- skills: every technical skill, tool, language, framework or technology the resume names, from the skills section or anywhere else (projects, experience, certifications). Copy each name exactly as written. Do not rename, translate or add any.
- projects: list EVERY project in the resume, one entry per project, in the order they appear. Never stop after the first one, and never merge two projects into one. Only real projects (personal, academic, team, open-source or internship projects). Do not list jobs, education or certificates as projects.
- Every project MUST have all three fields filled:
  - title: the project's own name, copied from the resume exactly as written, without the bullet, dates, links or the tech list. If a line reads "Smart Attendance System | Python, OpenCV", the title is "Smart Attendance System". If a project truly has no name, use its first few words.
  - tech_stack: only the technologies written in that project's own text (its title line, its "Tech stack:" line or its bullets). Copy them exactly. Empty list if none.
  - description: ALL of that project's sentences and bullet points, joined into one paragraph, copied from the resume. Do not summarise, do not shorten to one line, do not stop at the first bullet. Keep every bullet that belongs to the project, up to 800 characters.
- A new project usually starts at a line that is a name (not a sentence), often with a date range, a link or a tech list beside it. Bullets below it belong to that project until the next such line.
- If there are no skills or no projects return an empty list. Never invent items.`,
  outputShape: `{ "skills": [string], "projects": [ { "title": string, "tech_stack": [string], "description": string } ] }`,
};
