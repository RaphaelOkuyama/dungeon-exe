import type {
  ChallengeKind,
  Difficulty,
  EndgameDifficulty,
  EndgameMode,
  FacilityId,
  RelicId,
  WorldState,
} from '@dungeon/engine';
import type { AvailableLanguage, LanguageId } from '@dungeon/scripting';
import type { BreakpointSpec, StepKind } from '../runtime/debugger';
import type { DebugMode } from '../runtime/guildSession';

export type ToWorker =
  | {
      type: 'init';
      world?: WorldState;
      speed: number;
      name?: string;
      language?: AvailableLanguage;
      campaignId?: string;
    }
  | { type: 'run'; code: string; id?: number; language?: LanguageId }
  | { type: 'step'; code: string; id?: number; language?: LanguageId }
  | { type: 'pause'; id?: number }
  | { type: 'stop'; id?: number }
  | { type: 'select'; id: number }
  | { type: 'recruit'; name: string }
  | { type: 'member'; id: number; name: string; role: string }
  | { type: 'code'; id: number; code: string; language?: LanguageId }
  | { type: 'files'; files: Record<string, string> }
  | { type: 'world-pause'; paused: boolean }
  | { type: 'run-all'; scripts: { id: number; code: string; language?: LanguageId }[] }
  | { type: 'stop-all' }
  | { type: 'buy'; id: string }
  | { type: 'upgrade'; id: string }
  | { type: 'energy'; mode?: 'off' | 'auto' | 'reserve'; reserve?: number }
  | { type: 'speed'; speed: number }
  | { type: 'base-build'; facility: FacilityId; x: number; y: number; rotated?: boolean }
  | { type: 'base-project'; action: 'upgrade' | 'dismantle' | 'expand' | 'resume'; id?: number }
  | { type: 'base-place'; id: number; x: number; y: number; rotated: boolean }
  | { type: 'base-control'; id: number; action: 'pause' | 'priority'; value: number }
  | { type: 'challenge-enter'; kind: ChallengeKind; difficulty: Difficulty; level: number }
  | { type: 'challenge-leave' }
  | { type: 'challenge-craft'; id: string }
  | { type: 'challenge-equip'; id: string | null }
  | {
      type: 'education-run';
      contract: string;
      scripts: string[];
      publicIndex?: number;
      language?: LanguageId;
    }
  | { type: 'education-cancel' }
  | { type: 'endgame'; action: 'conclude' | 'advance' | 'extract' | 'abandon' }
  | { type: 'endgame-start'; mode: EndgameMode; difficulty: EndgameDifficulty }
  | { type: 'endgame-events'; enabled: boolean }
  | { type: 'endgame-relic'; action: 'buy' | 'equip'; relic: RelicId | null }
  | { type: 'genesis-run'; manifest: string; official: boolean }
  | { type: 'genesis-control'; action: 'pause' | 'resume' | 'cancel' }
  | { type: 'breakpoints'; id: number; hash: string; list: BreakpointSpec[] }
  | { type: 'watches'; id: number; list: string[] }
  | { type: 'debug-step'; id: number; kind: StepKind; code: string; language?: LanguageId }
  | { type: 'debug-resume'; id: number }
  | { type: 'debug-mode'; mode: DebugMode }
  | { type: 'profiling'; on: boolean }
  | { type: 'diagnostics'; on: boolean };
