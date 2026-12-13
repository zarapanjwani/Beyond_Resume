import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { api } from './api';
import { S } from '@/content/strings';
import { useAuth } from '@/context/AuthContext';
import type { Onboarding, CareerHistory, CreditsOverview, CreditTx, Dashboard, Paged, Profile, Recommendations, Resume, Roadmap, RoadmapListItem } from './types';

/** Query keys in one place so invalidation is consistent. */
export const keys = {
  dashboard: ['dashboard'] as const,
  profile: ['profile'] as const,
  credits: ['credits'] as const,
  onboarding: ['onboarding'] as const,
  transactions: (filter: string, page: number) => ['credits', 'tx', filter, page] as const,
  resumes: ['resumes'] as const,
  resume: (id: string) => ['resumes', id] as const,
  latestResume: ['resumes', 'latest'] as const,
  recs: ['career', 'recs'] as const,
  roadmaps: (page: number) => ['career', 'roadmaps', page] as const,
  roadmap: (id: string) => ['career', 'roadmap', id] as const,
  careerHistory: ['career', 'history'] as const,
  jdList: (page: number) => ['jd', 'list', page] as const,
  jd: (id: string) => ['jd', id] as const,
  drafts: ['builder', 'drafts'] as const,
  draft: (id: string) => ['builder', 'draft', id] as const,
  interviewSetup: ['interview', 'setup'] as const,
  interviewState: (id: string) => ['interview', 'state', id] as const,
  interviewReport: (id: string) => ['interview', 'report', id] as const,
  interviewHistory: (q: string) => ['interview', 'history', q] as const,
  compare: (a: string, b: string) => ['interview', 'compare', a, b] as const,
  chats: ['chat', 'list'] as const,
  chatMessages: (id: string) => ['chat', 'messages', id] as const,
};

export const useDashboard = () => useQuery({ queryKey: keys.dashboard, queryFn: () => api.get<Dashboard>('/dashboard') });
export const useProfile = () => useQuery({ queryKey: keys.profile, queryFn: () => api.get<Profile>('/profile') });
export const useOnboarding = () => useQuery({ queryKey: keys.onboarding, queryFn: () => api.get<Onboarding>('/onboarding'), staleTime: 60_000 });
export const useCredits = () => useQuery({ queryKey: keys.credits, queryFn: () => api.get<CreditsOverview>('/credits') });
export const useTransactions = (filter: string, page: number) =>
  useQuery({ queryKey: keys.transactions(filter, page), queryFn: () => api.get<Paged<CreditTx>>(`/credits/transactions?filter=${filter}&page=${page}&limit=10`), placeholderData: keepPreviousData });
export const useResumes = () => useQuery({ queryKey: keys.resumes, queryFn: async () => (await api.get<{ items: Resume[] }>('/resumes')).items });
export const useLatestResume = () => useQuery({ queryKey: keys.latestResume, queryFn: () => api.get<Resume | null>('/resumes/latest') });
export const useRecommendations = () => useQuery({ queryKey: keys.recs, queryFn: () => api.get<Recommendations>('/career/recommendations/latest') });
export const useRoadmaps = (page: number) => useQuery({ queryKey: keys.roadmaps(page), queryFn: () => api.get<Paged<RoadmapListItem>>(`/career/roadmaps?page=${page}&limit=10`), placeholderData: keepPreviousData });
export const useRoadmap = (id: string | undefined) => useQuery({ queryKey: keys.roadmap(id ?? ''), queryFn: () => api.get<Roadmap>(`/career/roadmaps/${id}`), enabled: Boolean(id) });
export const useCareerHistory = () => useQuery({ queryKey: keys.careerHistory, queryFn: () => api.get<CareerHistory>('/career/history') });

/** After anything that spends or refunds credits: refresh balances everywhere. */
export function useRefreshCredits() {
  const qc = useQueryClient();
  const { refreshUser } = useAuth();
  return () => { refreshUser().catch(() => undefined); qc.invalidateQueries({ queryKey: keys.credits }); qc.invalidateQueries({ queryKey: keys.dashboard }); qc.invalidateQueries({ queryKey: keys.interviewSetup }); };
}
const DEFAULT_COSTS: Record<string, number> = { INTERVIEW_APTITUDE: 10, INTERVIEW_TECHNICAL: 10, INTERVIEW_HR: 10, RESUME_AI_BUILD: 5, JD_MATCH: 5 };
/** Costs come from the server config; defaults only cover the moment before it loads. */
export function useCosts(): Record<string, number> {
  const { data } = useCredits();
  return data ? { ...DEFAULT_COSTS, ...Object.fromEntries(data.costs.map((c) => [c.action, c.cost])) } : DEFAULT_COSTS;
}
/**
 * Balance check for a paid action: both the monthly pool and today's allowance
 * must cover it. Unknown balance never blocks (the server still checks).
 */
export function useCreditGate(cost: number) {
  const { data } = useCredits();
  const balance = data?.balance;
  const left = data?.dailyLeft;
  const enoughBalance = balance === undefined || balance >= cost;
  const enoughToday = left === undefined || left >= cost;
  const enough = enoughBalance && enoughToday;
  const message = enoughBalance
    ? enoughToday ? '' : S.credits.gateDaily(cost, left ?? 0)
    : S.credits.gateBalance(cost, balance ?? 0);
  return { balance, dailyLeft: left, enough, enoughToday, message };
}
export { useMutation, useQueryClient, useQuery };
