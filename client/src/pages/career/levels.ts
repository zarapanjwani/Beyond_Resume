import type { CustomGoal, Phase, RoadmapData } from '@/services/types';

/** XP is only a view of real progress: every ticked step is worth the same. */
export const XP_PER_STEP = 10;

/** Progress keys, same as the server: tasks are `p{order}t{i}`, a phase without tasks is `p{order}`. */
export const levelKeys = (p: Phase) => (p.practiceTasks.length ? p.practiceTasks.map((_, i) => `p${p.order}t${i}`) : [`p${p.order}`]);
export const checklistKeys = (r: RoadmapData) => r.jobReadyChecklist.map((_, i) => `c${i}`);

export type LevelState = { unlocked: boolean; cleared: boolean; left: number; keys: string[]; doneCount: number };

/** Same rules as the server: a level opens when every earlier level is cleared. */
export function computeLevels(phases: Phase[], done: ReadonlySet<string>) {
  let open = true;
  const levels: LevelState[] = phases.map((p) => {
    const keysOf = levelKeys(p);
    const left = keysOf.filter((k) => !done.has(k)).length;
    const state = { unlocked: open, cleared: open && left === 0, left, keys: keysOf, doneCount: keysOf.length - left };
    open = open && left === 0;
    return state;
  });
  return { levels, finalOpen: open };
}

/** Totals for the scoreboard, all counted from the saved `done` list. */
export function computeTotals(r: RoadmapData, custom: CustomGoal[], done: ReadonlySet<string>) {
  const all = [...r.phases.flatMap(levelKeys), ...checklistKeys(r), ...custom.map((g) => g.id)];
  const stepsDone = all.filter((k) => done.has(k)).length;
  return { steps: all.length, stepsDone, xp: stepsDone * XP_PER_STEP };
}
