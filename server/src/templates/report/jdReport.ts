import { esc } from '../../utils/html.js';
import { bullets, chips, reportShell } from './base.js';
import type { JdResult } from '../../services/jdService.js';

export function jdReportHtml(input: { jobTitle: string; resumeLabel: string; score: number; createdAt: Date; result: JdResult }): string {
  const r = input.result;
  const body = `
<div class="row"><div class="card" style="min-width:130px"><div class="muted">Match score</div><div class="score">${input.score}%</div></div>
<div class="card" style="flex:1"><h3>Summary</h3><p>${esc(r.summary)}</p></div></div>
<h2>Skills you match</h2>${chips(r.matched, 'ok')}
<h2>Skills missing</h2>${chips(r.missing, 'bad')}
<h2>Strengths</h2>${bullets(r.strengths)}
<h2>Skill gaps</h2>${
    r.skillGaps.length ? r.skillGaps.map((g) => `<div class="card"><strong>${esc(g.skill)}</strong><br><span class="muted">${esc(g.why)}</span></div>`).join('') : '<p class="muted">None</p>'
  }
<h2>Improvement areas</h2>${bullets(r.improvementAreas)}
<h2>Resume suggestions</h2>${bullets(r.resumeSuggestions)}
<h2>Role details</h2>
<p><strong>Experience asked:</strong> ${esc(r.experienceRequired || 'Not specified')}</p>
<h3>Required skills</h3>${chips(r.requiredSkills)}
<h3>Preferred skills</h3>${chips(r.preferredSkills)}`;
  return reportShell(`JD match: ${input.jobTitle}`, `Resume: ${input.resumeLabel} · ${input.createdAt.toISOString().slice(0, 10)}`, body);
}
