import { esc } from '../../utils/html.js';
import { bullets, reportShell } from './base.js';
import type { InterviewReport } from '../../services/interviewReportService.js';

const TYPE_LABEL = { aptitude: 'Aptitude', technical: 'Technical', hr: 'Behavioural / HR' } as const;
const STATUS_LABEL: Record<string, string> = { completed: 'Completed', incomplete: 'Incomplete', not_attempted: 'Not attempted', failed_system: 'Failed (credits refunded)', not_started: 'Not started', in_progress: 'In progress' };

const bar = (name: string, value: number) =>
  `<div style="margin:3px 0"><div style="display:flex;justify-content:space-between"><span>${esc(name)}</span><strong>${Math.round(value)}%</strong></div><div style="height:7px;background:#e5e7eb;border-radius:4px"><div style="height:7px;width:${Math.max(0, Math.min(100, value))}%;background:#4f46e5;border-radius:4px"></div></div></div>`;

export function interviewReportHtml(r: InterviewReport): string {
  const date = r.session.startedAt ? new Date(r.session.startedAt).toISOString().slice(0, 10) : '';
  const rounds = r.rounds
    .map((round) => {
      const head = `<h2>${TYPE_LABEL[round.type]} round · ${esc(STATUS_LABEL[round.status] ?? round.status)}${round.score !== null ? ` · ${round.partial ? 'Partial ' : ''}${round.score}/100` : ''}</h2>`;
      if (round.status === 'not_attempted' || round.status === 'not_started') return `${head}<p class="muted">This round was not attempted. It is not counted in the overall score.</p>`;
      if (round.status === 'failed_system') return `${head}<p class="muted">This round could not be completed because of a problem on our side. The credits were refunded.</p>`;
      const banner = round.basicEvaluation ? '<p class="chip warn">Basic evaluation (AI was unavailable). Some scores are less detailed.</p>' : '';
      const summary = round.summary
        ? `<div class="card"><p>${esc(round.summary.overview)}</p>${round.summary.mode === 'basic' ? '<p class="muted">Basic summary</p>' : ''}</div>`
        : '';
      const charts = round.breakdown.map((b) => bar(b.name, b.value)).join('');
      const qs = round.questions
        .map((q) => {
          if (q.kind === 'mcq') {
            const opts = (q.options ?? []).map((o, i) => `<li${i === q.correctIndex ? ' style="color:#166534;font-weight:600"' : i === q.selectedIndex ? ' style="color:#991b1b"' : ''}>${esc(o)}${i === q.correctIndex ? ' (correct)' : ''}${i === q.selectedIndex ? ' (your answer)' : ''}</li>`).join('');
            return `<div class="card"><strong>Q${q.orderNo}. ${esc(q.text)}</strong><br><span class="muted">${esc(q.category ?? '')} · ${q.correct ? 'Correct' : q.selectedIndex === null ? 'No answer' : 'Wrong'}</span><ul>${opts}</ul><p class="muted">${esc(q.explanation ?? '')}</p></div>`;
          }
          const dims = (q.dimensions ?? []).filter((d) => d.status === 'scored').map((d) => `<tr><td>${esc(d.label)}</td><td>${d.score}/${d.max}</td><td>${esc(d.evidence)}</td></tr>`).join('');
          return `<div class="card"><strong>Q${q.orderNo}. ${esc(q.text)}</strong> ${q.isFallback ? '<span class="chip">Standard question</span>' : ''}${q.isFollowUp ? '<span class="chip">Follow-up</span>' : ''}
<p><span class="muted">Your answer:</span> ${esc(q.answer || 'No answer')}</p>
${q.understoodAs ? `<p><span class="muted">Understood as:</span> ${esc(q.understoodAs)}</p>` : ''}
<p><strong>${q.insufficient ? 'Insufficient evidence (not counted)' : `${q.score ?? 0}/${q.maxScore ?? 10}`}</strong> ${q.mode === 'basic' ? '<span class="chip warn">Basic evaluation</span>' : ''}</p>
<p>${esc(q.summary ?? '')}</p>
${q.expectedConcepts.length ? `<p class="muted">Expected concepts: ${esc(q.expectedConcepts.join(', '))}</p>` : ''}
<h3>What went well</h3>${bullets(q.whatWentWell)}<h3>What was missing</h3>${bullets(q.whatWasMissing)}<h3>How to improve</h3>${bullets(q.howToImprove)}
${dims ? `<table><tr><th>Criterion</th><th>Marks</th><th>Evidence</th></tr>${dims}</table>` : ''}</div>`;
        })
        .join('');
      return `${head}${banner}${summary}${charts}${qs}`;
    })
    .join('');
  const o = r.overallSummary;
  const body = `
<div class="row"><div class="card" style="min-width:140px"><div class="muted">Overall score</div><div class="score">${r.session.overallScore === null ? 'N/A' : `${r.session.overallScore}`}</div><div class="muted">${r.session.overallScore === null ? 'No completed round' : 'out of 100, completed rounds only'}</div></div>
<div class="card" style="flex:1"><h3>Rounds</h3><table><tr><th>Round</th><th>Status</th><th>Score</th></tr>${r.rounds.map((x) => `<tr><td>${TYPE_LABEL[x.type]}</td><td>${esc(STATUS_LABEL[x.status] ?? x.status)}</td><td>${x.score === null ? '-' : `${x.partial ? 'Partial ' : ''}${x.score}`}</td></tr>`).join('')}</table></div></div>
<h2>Strengths</h2>${bullets(o.strengths)}<h2>Weaknesses</h2>${bullets(o.weaknesses)}<h2>Improvement areas</h2>${bullets(o.improvementAreas)}
<h2>Recommended study topics</h2>${bullets(o.studyTopics)}<h2>Next steps</h2>${bullets(o.nextSteps)}
${rounds}`;
  return reportShell(`Mock interview report: ${r.session.role}`, `${r.session.difficulty} · ${r.session.level} · ${date}`, body);
}
