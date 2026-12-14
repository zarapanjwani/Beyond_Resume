/** Shapes returned by the API (mirrors server DTOs). */
export type User = { id: string; name: string; email: string; theme: 'light' | 'dark' | 'system'; creditsBalance: number; targetRole: string | null; createdAt: string };
export type Profile = { degree: string | null; fieldOfStudy: string | null; institution: string | null; graduationYear: number | null; experienceLevel: ExperienceLevel | null; targetRole: string | null; isComplete: boolean };
export type Project = { title: string; tech_stack: string[]; description: string };
export type Resume = {
  id: string; source: 'uploaded' | 'built'; label: string; originalFilename: string | null; status: string; skills: string[]; projects: Project[];
  skillsCount: number; projectsCount: number; extractionConfidence: string | null; confirmed: boolean; createdAt: string; isLatest: boolean; hasFile: boolean; isTailored?: boolean;
};
export type Paged<T> = { items: T[]; total: number; page: number; limit: number };
export type CreditTx = { id: string; type: 'GRANT' | 'CHARGE' | 'REFUND' | 'REFILL'; amount: number; balance_after: number; action: string | null; reason_code: string | null; description: string | null; related_type: string | null; related_id: string | null; created_at: string };
export type CreditsOverview = { balance: number; dailyLimit: number; dailyUsed: number; dailyLeft: number; nextDailyResetAt: string; nextRefillAt: string; refillTarget: number; costs: Array<{ action: string; label: string; cost: number }> };
export type Activity = { id: string; type: string; title: string; meta: Record<string, unknown>; createdAt: string };
export type Dashboard = {
  name: string; today: string; isNewUser: boolean;
  stats: { creditsLeft: number; creditsBalance: number; dailyLeft: number; dailyLimit: number; resumes: { count: number; latestLabel: string | null }; targetRole: string | null; jdMatches: number; roadmaps: number; interviewsCompleted: number; averageInterviewScore: number | null };
  readiness: { score: number; factors: Array<{ key: 'profile' | 'skills' | 'projects' | 'interview' | 'roadmap'; score: number; weight: number; tip: string; to: string }> };
  recentActivity: Activity[];
  progress: Array<{ sessionId: string; role: string; score: number; date: string }>;
  currentFocus: { targetRole: string | null; roadmap: { id: string; role: string; phases: number; skillsToLearn: number; estimatedTotalWeeks: number; readinessLevel: string | null; createdAt: string } | null };
  latestResume: { id: string; label: string; source: string; createdAt: string; skillsCount: number; projectsCount: number } | null;
};
export type RoleRec = { role: string; category: 'technical' | 'non_technical'; match_reason: string; matched_skills: string[]; missing_core_skills: string[] };
export type Recommendations = { resume: { id: string; label: string } | null; recommendation: { id: string; roles: RoleRec[]; resumeLabel: string; createdAt: string } | null };
export type RoleCheck = { valid: boolean; verified: boolean; normalizedRole: string | null; category: string | null; message: string | null };
export type PhaseIdea = { title: string; summary: string };
export type Phase = { order: number; title: string; durationWeeks: number; goals: string[]; skillsToLearn: string[]; learningTopics: string[]; practiceTasks: string[]; milestone: string; ideas?: { beginner: PhaseIdea; intermediate: PhaseIdea; advanced: PhaseIdea; jobReady: PhaseIdea } };
export type RoadmapData = { summary: string; readinessLevel: string; currentSkills: string[]; missingSkills: string[]; requiredTechnologies: string[]; phases: Phase[]; estimatedTotalWeeks: number; jobReadyChecklist: string[] };
export type ProjectIdea = { title: string; difficulty: string; description: string; learningObjectives: string[]; techStack: string[]; skillsGained: string[]; keyFeatures: string[]; suggestedSteps: string[]; linkedPhase: number; industryRelevance: string };
export type CustomGoal = { id: string; text: string };
export type Roadmap = { id: string; role: string; resumeLabel: string; createdAt: string; roadmap: RoadmapData; projects: ProjectIdea[]; progress: { done: string[] }; custom: CustomGoal[] };
export type RoadmapListItem = { id: string; role: string; resumeLabel: string; createdAt: string; phases: number; estimatedTotalWeeks: number; readinessLevel: string };
export type CareerHistory = {
  roleSelections: Array<{ id: string; role: string; custom: boolean; createdAt: string }>;
  roadmaps: Array<{ id: string; role: string; resumeLabel: string; createdAt: string; projectsCount: number }>;
  jdAnalyses: Array<{ id: string; jobTitle: string | null; score: number | null; resumeLabel: string; createdAt: string }>;
};
export type JdResult = {
  score: number | null; matched: string[]; missing: string[]; matchedRequired: string[]; missingRequired: string[]; matchedPreferred: string[]; missingPreferred: string[];
  requiredPct: number | null; preferredPct: number | null; jobTitle: string; requiredSkills: string[]; preferredSkills: string[]; responsibilities: string[]; experienceRequired: string;
  strengths: string[]; skillGaps: Array<{ skill: string; why: string }>; improvementAreas: string[]; resumeSuggestions: string[]; summary: string;
};
export type JdMatch = { id: string; jobTitle: string | null; score: number | null; resumeLabel: string; inputType: string; createdAt: string; result?: JdResult; refundMessage?: string };
export type BuilderData = {
  personal: { fullName: string; email: string; phone: string; location: string; links: Array<{ label: string; url: string }> };
  summary: string;
  education: Array<{ degree: string; field: string; institution: string; startYear: string; endYear: string; score: string }>;
  skills: Array<{ category: string; items: string[] }>;
  projects: Array<{ title: string; techStack: string[]; description: string; link: string }>;
  noExperience: boolean;
  experience: Array<{ role: string; company: string; startDate: string; endDate: string; current: boolean; bullets: string[] }>;
  achievements: string[];
  certifications: Array<{ name: string; issuer: string; year: string }>;
};
export type TemplateName = 'classic' | 'creative' | 'modern' | 'professional';
export type AiResult = { summary: string; projects: Record<string, string>; experience: Record<string, string[]>; achievements: string[]; keptOriginal: number; generatedAt: string };
export type Draft = { id: string; mode: 'ai' | 'manual'; data: BuilderData; aiResult: AiResult | null; aiRuns: number; step: number; template: TemplateName; status: string; resumeId: string | null; updatedAt: string };

/* interview */
export type RoundType = 'aptitude' | 'technical' | 'hr';
export type InterviewSetup = {
  resume: { id: string; label: string; createdAt: string; hasContent: boolean } | null; roles: string[]; roleCategories: Record<string, 'technical' | 'non_technical'>; defaultRole: string | null; targetRole: string | null;
  candidateLevel: 'fresher' | 'experienced'; costs: Record<RoundType, number>; estimatedMinutes: Record<RoundType, [number, number]>; creditsLeft: number; creditsBalance: number; dailyLeft: number; dailyLimit: number;
  activeSession: { id: string; role: string; startedAt: string | null; lastActivityAt: string; rounds: Array<{ type: RoundType; status: string }> } | null;
};
export type IQuestion = {
  id: string; orderNo: number; kind: 'mcq' | 'open'; category: string | null; text: string; options: string[] | null; complexity: string; durationSec: number;
  status: string; timerStarted: boolean; deadlineAt: string | null; draft: { text: string; index: number | null }; selectedIndex: number | null; isFallback: boolean;
};
export type IRound = { id: string; type: RoundType; orderNo: number; status: string; score: number | null; partial: boolean; failureMessage: string | null };
export type InterviewState = {
  serverTime: string;
  session: { id: string; role: string; difficulty: string; level: string; status: string; selectedRounds: RoundType[]; roleCategory: 'technical' | 'non_technical'; resumeLabel: string; startedAt: string | null; overallScore: number | null };
  rounds: IRound[];
  currentRound: { id: string; type: RoundType; minQuestions: number; maxQuestions: number; asked: number; answered: number; total: number | null } | null;
  nextRoundId: string | null; questions: IQuestion[] | null; currentQuestion: IQuestion | null;
};
export type Slice = { name: string; value: number; count: number };
export type ReportQuestion = {
  orderNo: number; kind: 'mcq' | 'open'; text: string; category: string | null; status: string; options: string[] | null; selectedIndex: number | null; correctIndex: number | null;
  correct: boolean; explanation: string | null; answer: string; understoodAs: string | null; score: number | null; maxScore: number | null; mode: string | null; insufficient: boolean;
  summary: string | null; whatWentWell: string[]; whatWasMissing: string[]; howToImprove: string[]; expectedConcepts: string[];
  dimensions: Array<{ key: string; label: string; score: number; max: number; evidence: string; status: string }> | null; isFallback: boolean; isFollowUp: boolean; submittedBy: string | null; inputMode: string | null;
};
export type SummaryJson = { overview: string; strengths: string[]; weaknesses: string[]; improvementAreas: string[]; studyTopics: string[]; nextSteps: string[]; mode?: 'ai' | 'basic' };
export type InterviewReport = {
  session: { id: string; role: string; difficulty: string; level: string; status: string; roleCategory?: 'technical' | 'non_technical'; resumeLabel: string; startedAt: string | null; endedAt: string | null; durationSec: number | null; overallScore: number | null };
  rounds: Array<{ id: string; type: RoundType; status: string; score: number | null; partial: boolean; scoreMode: string | null; basicEvaluation: boolean; summary: SummaryJson | null; breakdown: Slice[]; stats: { total: number; attempted: number; correct: number | null; scoredQuestions: number }; questions: ReportQuestion[] }>;
  overallSummary: { strengths: string[]; weaknesses: string[]; improvementAreas: string[]; studyTopics: string[]; nextSteps: string[] };
  charts: { roundComparison: Array<{ round: RoundType; score: number; partial: boolean }>; aptitudeByCategory: Slice[]; technicalByTopic: Slice[]; behaviouralByCriteria: Slice[] };
};
export type InterviewHistory = {
  items: Array<{ id: string; createdAt: string; role: string; difficulty: string; level: string; status: string; overallScore: number | null; durationSec: number | null; rounds: Array<{ id: string; type: RoundType; status: string; score: number | null }> }>;
  page: number; limit: number; total: number; progress: Array<{ sessionId: string; role: string; score: number; date: string }>;
  focusAreas: Array<{ name: string; kind: 'weak_area' | 'missed_concept'; times: number }>;
};
export type Compare = {
  a: { id: string; role: string; difficulty: string; createdAt: string; overallScore: number | null }; b: { id: string; role: string; difficulty: string; createdAt: string; overallScore: number | null };
  rounds: Array<{ type: RoundType; a: { status: string; score: number | null; slices: Slice[] }; b: { status: string; score: number | null; slices: Slice[] }; overallDiff: number | null; categories: Array<{ name: string; a: number; b: number; diff: number }>; changes: string[] }>;
};
export type ChatConversation = { id: string; title: string; createdAt: string; updatedAt: string };
export type ChatMessage = { id: string; role: 'user' | 'assistant'; content: string; stopped: boolean; provider: string | null; createdAt: string };

/* job discovery */
export type WorkMode = 'onsite' | 'remote' | 'hybrid' | 'unknown';
export type SearchMode = Exclude<WorkMode, 'unknown'>;
export type EmploymentType = 'full_time' | 'internship' | 'part_time' | 'contract' | 'freelance' | 'temporary' | 'unknown';
/** One experience scale for the whole app (profile, welcome questions, Find Jobs, certifications). Internships count as Fresher. */
export type ExperienceLevel = 'fresher' | '0-1' | '1-3' | '3-5';
export type ExpLevel = ExperienceLevel | 'any';
export type SiteLink = { site: 'linkedin' | 'naukri' | 'internshala'; label: string; url: string };
export type Freshness = { lastRefreshAt: string | null; nextRefreshAt: string | null; running: boolean };
export type JobsMeta = Freshness & { categories: Array<{ name: string; roles: Array<{ id: number; name: string; aliases: string[] }> }>; activeJobs: number; sources: string[] };
export type JobBrowseResult = {
  companies: Array<{ name: string; openJobs: number; careersUrl: string | null }>;
  items: JobCard[]; total: number; page: number; pageSize: number; company: string;
};
export type Place = { name: string; state: string };
export type NearbyPlaces = { center: Place; nearby: Array<Place & { km: number }> };
export type JobCard = {
  id: string; title: string; company: string; location: string | null; cities: string[]; workMode: WorkMode; remoteScope: string | null; remoteRegion: string | null;
  employmentType: EmploymentType; experience: { min: number; max: number | null } | null; salary: string | null; postedAt: string | null; firstSeenAt: string; lastCheckedAt: string; lastUpdatedAt: string;
  skills: string[]; source: { name: string; kind: string }; alsoOn: string[]; verification: 'source' | 'admin' | 'unverified'; status: 'active' | 'expired' | 'closed' | 'needs_review';
  freshness: 'new' | 'updated' | null; distanceKm: number | null; match: { score: number | null; matched: string[]; missing: string[]; role: 'exact' | 'alias' | 'tokens' | 'related' } | null; applyUrl: string; saved: boolean;
};
export type JobDetail = JobCard & { description: string; preferredSkills: string[]; allSkills: string[]; companyUrl: string | null; sourceUrl: string; linkedinUrl: string | null; roleName: string | null; canRecheck: boolean; otherSources: Array<{ name: string; url: string }> };
export type JobCriteria = {
  roleId?: number; roleText?: string; skills: string[]; city: string; radiusKm: number; includeNearby: boolean; excludeCities: string[];
  modes: SearchMode[]; experience: ExpLevel[]; employmentTypes: Array<Exclude<EmploymentType, 'unknown'>>; includeRestrictedRemote: boolean;
};
export type JobRefine = {
  companies: string[]; sources: string[]; requiredSkills: string[]; postedWithinDays?: number; maxDistanceKm?: number; salaryListed: boolean; verifiedOnly: boolean;
  sort: 'relevant' | 'newest' | 'oldest' | 'updated' | 'score' | 'company'; view: 'matches' | 'unknown_mode';
};
export type Facet = Array<{ name: string; n: number }>;
export type JobSearchResult = Freshness & {
  items: JobCard[]; page: number; pageSize: number; total: number; counts: { matches: number; unknownMode: number };
  /** The role itself had no jobs, so related roles (step "related") or the 5 nearest roles (step "top") were used. */
  widened?: { step: 'related' | 'top'; roles: string[] } | null;
  facets: { companies: Facet; sources: Facet; skills: Facet };
  context: { role: { id: number | null; name: string; custom: boolean }; center: Place | null; nearby: Array<Place & { km: number; included: boolean }>; radiusKm: number; matchAvailable: boolean };
  siteLinks: SiteLink[];
};
export type MatchExplanation = {
  role: { level: 'exact' | 'alias' | 'tokens' | 'related' };
  skills: { known: boolean; matched: string[]; missing: string[]; preferredMatched: string[]; preferredMissing: string[] };
  experience: { status: 'fits' | 'internship' | 'not_specified' | 'any' };
  location: { status: 'in_city' | 'nearby' | 'remote_india' | 'remote_worldwide' | 'remote_region' | 'remote_unknown' | 'remote_restricted'; city: string | null; km: number | null };
  mode: { status: 'fits' | 'unknown' };
  score: number | null; summary: string;
};
export type JobExplain = { usedResume: boolean; hasSkills: boolean; explanation: MatchExplanation | null; roleMatches: boolean; searchedRole: string; fitsSearch: boolean; experienceLabel: { min: number; max: number | null } | null };

export type Notification = { id: string; type: string; title: string; createdAt: string; unread: boolean };
export type Notifications = { items: Notification[]; unread: number };

export type Onboarding = { needsOnboarding: boolean; needsTour: boolean; profile: Profile };
