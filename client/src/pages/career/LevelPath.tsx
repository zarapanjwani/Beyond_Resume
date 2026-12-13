import { Check, Lock, Star, Trophy } from 'lucide-react';
import { S } from '@/content/strings';
import { cx } from '@/utils/format';
import type { Phase } from '@/services/types';
import type { LevelState } from './levels';
import './roadmap-game.css';

const t = S.career;

/** Path geometry. Fixed width so it fits a 360px phone; offsets swing the path left and right. */
const W = 300;
const ROW = 164;
const NODE_TOP = 12;
const CY = NODE_TOP + 35;
const TOP_PAD = 44; // room for the "Start" flag above the first node
const SWING = [0, 58, 76, 40, -40, -76, -58];
const offsetOf = (i: number) => SWING[i % SWING.length]!;

export type NodeKind = 'locked' | 'current' | 'cleared';
export type PathNode = { name: string; title: string; kind: NodeKind; final: boolean; done: number; total: number; foundation?: boolean };

/** Builds the node list from real progress: one node per phase, then the job-ready level. */
export function buildNodes(phases: Phase[], levels: LevelState[], finalOpen: boolean, checklistDone: number, checklistTotal: number): PathNode[] {
  const nodes: PathNode[] = phases.map((p, i) => {
    const s = levels[i]!;
    return { name: t.level(i + 1), title: p.title, kind: !s.unlocked ? 'locked' : s.cleared ? 'cleared' : 'current', final: false, done: s.doneCount, total: s.keys.length, foundation: i === 0 };
  });
  const finalCleared = finalOpen && checklistDone === checklistTotal;
  nodes.push({ name: t.level(phases.length + 1), title: t.finalLevel, kind: !finalOpen ? 'locked' : finalCleared ? 'cleared' : 'current', final: true, done: checklistDone, total: checklistTotal });
  return nodes;
}

export function LevelPath({ nodes, label, onOpen, onLocked }: { nodes: PathNode[]; label: string; onOpen: (i: number) => void; onLocked: (i: number) => void }) {
  const pts = nodes.map((_, i) => ({ x: W / 2 + offsetOf(i), y: TOP_PAD + i * ROW + CY }));
  const height = TOP_PAD + nodes.length * ROW;
  return (
    <div className="rg-board relative mx-auto overflow-hidden rounded-3xl border border-border px-2 pb-4 pt-2 sm:px-6">
      <div className="relative mx-auto" style={{ width: W, maxWidth: '100%', height }}>
        {/* The road between levels: walked segments are green, the rest is a dotted trail */}
        <svg aria-hidden width={W} height={height} viewBox={`0 0 ${W} ${height}`} className="pointer-events-none absolute left-1/2 top-0 -translate-x-1/2 overflow-visible">
          {pts.slice(0, -1).map((a, i) => {
            const b = pts[i + 1]!;
            const d = `M ${a.x} ${a.y} C ${a.x} ${a.y + ROW / 2}, ${b.x} ${b.y - ROW / 2}, ${b.x} ${b.y}`;
            const walked = nodes[i]!.kind === 'cleared';
            return (
              <g key={i}>
                <path d={d} fill="none" strokeLinecap="round" strokeWidth={14} stroke="rgb(var(--border))" opacity={0.7} />
                <path d={d} fill="none" strokeLinecap="round" strokeWidth={walked ? 8 : 4} stroke={walked ? 'rgb(var(--success))' : 'rgb(var(--rule))'} strokeDasharray={walked ? undefined : '1 12'} />
              </g>
            );
          })}
        </svg>

        <ol aria-label={label} className="relative" style={{ paddingTop: TOP_PAD }}>
          {nodes.map((n, i) => {
            const locked = n.kind === 'locked';
            const current = n.kind === 'current';
            const status = locked ? t.stateLocked : n.kind === 'cleared' ? t.stateCleared : t.stateCurrent(n.done, n.total);
            const state = locked ? 'locked' : n.kind === 'cleared' ? 'cleared' : n.final ? 'final' : 'current';
            return (
              <li key={i} className="relative flex flex-col items-center" style={{ height: ROW, paddingTop: NODE_TOP, transform: `translateX(${offsetOf(i)}px)` }}>
                <button type="button" className="rg-node" data-state={state} data-current={current || undefined}
                  aria-disabled={locked || undefined} aria-label={t.nodeAria(`${n.name}: ${n.title}`, status)}
                  onClick={() => (locked ? onLocked(i) : onOpen(i))}>
                  {current && <span aria-hidden className="rg-flag rounded-lg border border-gilt bg-surface px-2.5 py-1 text-xs font-bold text-gilt-ink shadow-card">{n.done > 0 ? t.nodeContinue : t.nodeStart}</span>}
                  <span aria-hidden className="relative">
                    {locked ? <Lock className="h-6 w-6" strokeWidth={2.4} />
                      : n.final ? <Trophy className="h-7 w-7" strokeWidth={2.2} />
                      : n.kind === 'cleared' ? <Check className="h-8 w-8" strokeWidth={3} />
                      : <span className="font-display text-[1.9rem] leading-none">{i + 1}</span>}
                  </span>
                </button>
                <div aria-hidden className="mt-4 w-40 text-center">
                  <div className={cx('flex items-center justify-center gap-1 text-2xs font-semibold', locked ? 'text-muted' : 'text-gilt-ink')}>
                    {n.foundation && <Star className="h-3 w-3" aria-hidden />}
                    {n.foundation ? `${n.name}, ${t.foundation}` : n.name}
                    {current && n.total > 0 && <span className="text-muted">({n.done}/{n.total})</span>}
                  </div>
                  <div className={cx('mt-0.5 line-clamp-2 font-serif text-sm leading-snug', locked && 'text-muted')}>{n.title}</div>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
