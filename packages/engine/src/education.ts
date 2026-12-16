export const MEDALS = ['bronze', 'silver', 'gold'] as const;
export const EDUCATION_HISTORY_LIMIT = 80;
export const EDUCATION_SOURCE_BUDGET = 640_000;
export type Medal = (typeof MEDALS)[number];

export const VERDICTS = [
  'APPROVED',
  'PARTIALLY_APPROVED',
  'WRONG_ANSWER',
  'OBJECTIVE_NOT_REACHED',
  'TICK_LIMIT',
  'INSTRUCTION_LIMIT',
  'MEMORY_LIMIT',
  'RUNTIME_ERROR',
  'INVALID_ACTION',
  'REQUIREMENT_VIOLATION',
  'CANCELLED',
  'INTERNAL_ERROR',
] as const;
export type Verdict = (typeof VERDICTS)[number];

export interface EducationMetrics {
  ticks: number;
  instructions: number;
  computeTicks: number;
  gameplayTicks: number;
  apiCalls: number;
  invalidActions: number;
  validActions: number;
  events: number;
}

export interface EducationCaseResult {
  verdict: Verdict;
  message?: string;
  line?: number;
  expected?: string;
  actual?: string;
}

export interface EducationReport {
  contract: string;
  version: number;
  engine: string;
  language: 'python' | 'javascript' | 'java' | 'csharp' | 'go' | 'c' | 'cpp' | 'rust';
  runtimeVersion?: string;
  costModel?: string;
  hashes: string[];
  configuration: string;
  limits: { ticks: number; instructions: number; events: number };
  verdict: Verdict;
  medal?: Medal;
  metrics: EducationMetrics;
  actors: {
    id: number;
    instructions: number;
    computeTicks: number;
    gameplayTicks: number;
    apiCalls: number;
  }[];
  publicCases: EducationCaseResult[];
  hidden: { passed: number; total: number; verdicts: Partial<Record<Verdict, number>> };
}

export interface EducationSubmission extends EducationReport {
  id: number;
  tick: number;
  scripts: string[];
  reward: number;
}

export interface EducationProgress {
  rev: number;
  next: number;
  tower: number;
  claims: Record<string, Medal>;
  history: EducationSubmission[];
}
