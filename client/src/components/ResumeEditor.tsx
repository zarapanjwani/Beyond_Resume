import { Plus, Trash2 } from 'lucide-react';
import { S } from '@/content/strings';
import { Button, EmptyState, Input, SectionTitle, Textarea } from '@/components/ui';
import { ChipInput } from '@/components/ChipInput';
import type { Project } from '@/services/types';

export type ResumeContent = { skills: string[]; projects: Project[] };

/** The four review categories only (PRD 11.3): skills, projects, project tech stack, project descriptions. */
export function ResumeEditor({ value, onChange, readOnly, errors = {} }: { value: ResumeContent; onChange: (v: ResumeContent) => void; readOnly?: boolean; errors?: Record<string, string> }) {
  const t = S.resume;
  const setProject = (i: number, patch: Partial<Project>) => onChange({ ...value, projects: value.projects.map((p, idx) => (idx === i ? { ...p, ...patch } : p)) });
  return (
    <div className="space-y-6">
      <section className="card p-5" aria-labelledby="skills-h">
        <SectionTitle id="skills-h" title={t.skills} className="ledger-rule" />
        {readOnly ? (
          value.skills.length ? <ul className="flex flex-wrap gap-2">{value.skills.map((s) => <li key={s} className="chip border-primary/15 bg-primary-soft text-primary">{s}</li>)}</ul> : <p className="text-sm text-muted">{t.noSkills}</p>
        ) : <ChipInput value={value.skills} onChange={(skills) => onChange({ ...value, skills })} placeholder={t.addSkill} hint={t.skillsHint} max={100} error={errors.skills} addLabel={t.addSkill} />}
      </section>

      <section aria-labelledby="proj-h">
        <SectionTitle id="proj-h" title={t.projects}
          right={!readOnly && <Button variant="secondary" size="sm" icon={<Plus className="h-4 w-4" />} disabled={value.projects.length >= 20} onClick={() => onChange({ ...value, projects: [...value.projects, { title: '', tech_stack: [], description: '' }] })}>{t.addProject}</Button>} />
        {errors.projects && <p role="alert" className="mb-2 text-xs font-medium text-danger">{errors.projects}</p>}
        {value.projects.length === 0 ? <div className="card"><EmptyState message={t.noProjects} /></div> : (
          <div className="space-y-4">
            {value.projects.map((p, i) => (
              <article key={i} className="card space-y-4 p-5">
                {readOnly ? (
                  <>
                    <h3 className="font-serif text-lg font-normal">{p.title}</h3>
                    {p.tech_stack.length > 0 && <ul className="flex flex-wrap gap-2">{p.tech_stack.map((x) => <li key={x} className="chip">{x}</li>)}</ul>}
                    <p className="whitespace-pre-line text-sm text-muted">{p.description || '-'}</p>
                  </>
                ) : (
                  <>
                    <div className="flex items-start gap-3">
                      <Input className="min-w-0 flex-1" label={t.projectTitle} value={p.title} maxLength={140} onChange={(e) => setProject(i, { title: e.target.value })} error={errors[`projects.${i}.title`]} />
                      <Button variant="ghost" size="sm" className="mt-7 text-danger hover:bg-danger-soft" aria-label={`${t.deleteProject} ${i + 1}`} onClick={() => onChange({ ...value, projects: value.projects.filter((_, idx) => idx !== i) })}><Trash2 className="h-4 w-4" aria-hidden /></Button>
                    </div>
                    <ChipInput label={t.techStack} value={p.tech_stack} onChange={(tech_stack) => setProject(i, { tech_stack })} placeholder={t.addTech} max={30} itemMax={40} addLabel={t.addTech} />
                    <Textarea label={t.description} value={p.description} counter={2000} onChange={(e) => setProject(i, { description: e.target.value })} error={errors[`projects.${i}.description`]} rows={5} />
                  </>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

/** Client-side limits matching the server (PRD 11.3). Returns field errors keyed like the editor expects. */
export function validateResumeContent(v: ResumeContent, requireContent: boolean): Record<string, string> {
  const e: Record<string, string> = {};
  if (v.skills.length > 100) e.skills = S.resume.limit.skills;
  if (v.projects.length > 20) e.projects = S.resume.limit.projects;
  v.projects.forEach((p, i) => {
    if (!p.title.trim()) e[`projects.${i}.title`] = S.resume.limit.title;
    else if (p.title.trim().length > 120) e[`projects.${i}.title`] = S.resume.limit.titleLong;
    if (p.description.length > 2000) e[`projects.${i}.description`] = S.resume.limit.desc;
  });
  if (requireContent && v.skills.length === 0 && v.projects.length === 0) e.projects = S.resume.emptyContent;
  return e;
}
