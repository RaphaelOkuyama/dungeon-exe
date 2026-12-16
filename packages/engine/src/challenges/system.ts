import { CONFIG } from '../config';
import type { World } from '../world';
import { ARTIFACTS, artifactDef } from './artifacts';
import { chessRules } from './chess';
import { circuitsRules } from './circuits';
import {
  ChallengeError,
  DIFFICULTIES,
  DIFFICULTY_NAME,
  dirArg,
  en,
  transformDir,
  tup,
  type ChallengeKind,
  type ChallengeStatus,
  type Ctx,
  type Difficulty,
  type Plain,
  type Rules,
} from './core';
import { lifeRules } from './life';
import { mirrorsRules } from './mirrors';
import { hideRunes, runesRules, type RunesGame } from './runes';
import type { WorldState } from '../world';
import { snakeRules } from './snake';
import { sokobanRules } from './sokoban';
import { sudokuRules } from './sudoku';
import { tetrominoRules } from './tetromino';
import { towersRules } from './towers';

/* ChallengeRegistry + ChallengeSystem: identidade, semente, ciclo de vida, custos, recompensas,
 * recordes e artefatos são compartilhados; as regras de cada minijogo ficam no seu módulo. */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const REGISTRY: Record<ChallengeKind, Rules<any>> = {
  snake: snakeRules,
  sokoban: sokobanRules,
  tetromino: tetrominoRules,
  runes: runesRules,
  mirrors: mirrorsRules,
  towers: towersRules,
  circuits: circuitsRules,
  sudoku: sudokuRules,
  chess: chessRules,
  life: lifeRules,
};

export interface ChallengeInfo {
  kind: ChallengeKind;
  constant: string;
  name: string;
  tech: string;
  concepts: string[];
  description: string;
}
export const CHALLENGES: ChallengeInfo[] = [
  {
    kind: 'sokoban',
    constant: 'Sokoban',
    name: 'Câmara dos Guardiões',
    tech: 'rune_blocks',
    concepts: ['busca de estados', 'BFS', 'backtracking', 'detecção de estados insolúveis'],
    description: 'Empurre os blocos rúnicos até os destinos. Blocos não podem ser puxados.',
  },
  {
    kind: 'snake',
    constant: 'Snake',
    name: 'Serpente Ancestral',
    tech: 'serpent_crown',
    concepts: ['planejamento de caminhos', 'BFS', 'ciclo hamiltoniano', 'heurísticas'],
    description:
      'Colete orbes e cresça sem bater nas paredes nem no próprio corpo. Exige a Coroa da Serpente.',
  },
  {
    kind: 'tetromino',
    constant: 'Tetromino',
    name: 'Forja dos Tetraminós',
    tech: 'tetrominoes',
    concepts: ['matrizes', 'avaliação de estados', 'heurísticas'],
    description: 'Encaixe cristais de quatro células e complete linhas antes que o espaço acabe.',
  },
  {
    kind: 'runes',
    constant: 'RuneField',
    name: 'Campo de Runas Explosivas',
    tech: 'inference',
    concepts: ['inferência lógica', 'restrições', 'probabilidade', 'conjuntos'],
    description: 'Revele as células seguras deduzindo onde estão as runas pelos números vizinhos.',
  },
  {
    kind: 'mirrors',
    constant: 'Mirrors',
    name: 'Câmara dos Espelhos',
    tech: 'mirror_optics',
    concepts: ['geometria', 'reflexão', 'simulação', 'busca de estados'],
    description: 'Gire os espelhos para levar a luz certa a cada receptor.',
  },
  {
    kind: 'towers',
    constant: 'Siege',
    name: 'Cerco da Fortaleza',
    tech: 'siege_towers',
    concepts: ['alocação', 'priorização', 'orçamento', 'agendamento'],
    description: 'Construa e melhore torres e escolha alvos para resistir às ondas.',
  },
  {
    kind: 'circuits',
    constant: 'Circuits',
    name: 'Circuitos Arcanos',
    tech: 'arcane_circuits',
    concepts: ['álgebra booleana', 'tabelas-verdade', 'grafos de dependência'],
    description: 'Monte portas lógicas que reproduzam a tabela-verdade pedida.',
  },
  {
    kind: 'sudoku',
    constant: 'Sudoku',
    name: 'Tabuleiro das Nove Runas',
    tech: 'constraints',
    concepts: ['backtracking', 'satisfação de restrições', 'propagação', 'variável mais restrita'],
    description: 'Preencha a grade sem repetir runas em linha, coluna ou região.',
  },
  {
    kind: 'chess',
    constant: 'Chess',
    name: 'Xadrez Arcano',
    tech: 'arcane_chess',
    concepts: ['minimax', 'poda alfa-beta', 'avaliação de posições', 'árvores de busca'],
    description: 'Dê xeque-mate dentro do número de lances. O adversário defende com busca limitada.',
  },
  {
    kind: 'life',
    constant: 'Automaton',
    name: 'Jardim dos Autômatos',
    tech: 'automata',
    concepts: ['autômatos celulares', 'simulação', 'atualização simultânea', 'emergência'],
    description: 'Prepare células vivas e deixe evoluir até cumprir o objetivo.',
  },
];
const infoOf = new Map(CHALLENGES.map((c) => [c.kind, c]));
export const challengeByConstant = (c: string) => CHALLENGES.find((x) => x.constant === c);

export interface ActiveChallenge {
  uid: number;
  kind: ChallengeKind;
  difficulty: Difficulty;
  level: number;
  seed: number;
  artifact: string | null;
  adventurer: number;
  start: number;
  end: number | null;
  status: 'ACTIVE' | 'VICTORY' | 'DEFEAT';
  done: boolean;
  actions: number;
  invalid: number;
  deadline: number | null;
  messages: number;
  attempt: number;
  script: string;
  instr0: number;
  instr: number;
  measurement?: AttemptMeasurement;
  g: unknown;
  why: string;
}
export interface AttemptMeasurement {
  instructions: number;
  computeTicks: number;
  gameplayTicks: number;
  apiCalls: number;
  restarts: number;
  runs: number;
}
export interface ChallengeRecord {
  kind: ChallengeKind;
  difficulty: Difficulty;
  level: number;
  artifact: string | null;
  seed: number;
  score: number;
  ticks: number;
  instructions: number;
  measurement?: AttemptMeasurement;
  actions: number;
  invalidActions?: number;
  adventurer?: number;
  result: 'VICTORY' | 'DEFEAT' | 'ABANDONED';
  script: string;
  tick: number;
}
export interface ChallengeHistory {
  uid: number;
  kind: ChallengeKind;
  difficulty: Difficulty;
  level: number;
  artifact: string | null;
  adventurer: number;
  start: number;
  end: number;
  status: ChallengeStatus;
  score: number;
  rewards: string;
  measurement?: AttemptMeasurement;
  actions?: number;
  invalidActions?: number;
}
export interface ChalState {
  next: number;
  /** chave = id do aventureiro */
  active: Record<string, ActiveChallenge>;
  history: ChallengeHistory[];
  records: Record<string, ChallengeRecord>;
  /** recompensas únicas já entregues (primeira vitória, artefato inicial) */
  claims: string[];
  /** maior comprimento da Serpente já pago, por tabuleiro */
  scaleBest: Record<string, number>;
  scales: number;
  fragments: number;
  artifacts: string[];
  equipped: string | null;
}

export const newChalState = (): ChalState => ({
  next: 1,
  active: {},
  history: [],
  records: {},
  claims: [],
  scaleBest: {},
  scales: 0,
  fragments: 0,
  artifacts: [],
  equipped: null,
});

export const recordKey = (kind: string, d: string, level: number, artifact: string | null) =>
  `${kind}|${d}|${level}|${artifact ?? '-'}`;

/** Funções genéricas do Salão (sempre roteadas ao sistema). */
export const HALL_FUNCTIONS: Record<string, [number, number]> = {
  get_challenges: [0, 0],
  enter_challenge: [1, 3],
  leave_challenge: [0, 0],
  restart_challenge: [0, 0],
  get_challenge_state: [0, 0],
  get_challenge_score: [0, 0],
  get_challenge_type: [0, 0],
  get_challenge_deadline: [0, 0],
  get_board_size: [0, 0],
  get_challenge_record: [1, 3],
  get_scales: [0, 0],
  get_fragments: [0, 0],
};
export const ARTIFACT_FUNCTIONS: Record<string, [number, number]> = {
  get_artifacts: [0, 0],
  craft_artifact: [1, 1],
  equip_artifact: [1, 1],
  unequip_artifact: [0, 0],
  get_active_artifact: [0, 0],
  get_direction_transform: [1, 1],
};
/** nome → aridade e desafios que o implementam (move/can_move existem em mais de um) */
export const GAME_FUNCTIONS = new Map<string, { arity: [number, number]; kinds: ChallengeKind[] }>();
for (const [kind, rules] of Object.entries(REGISTRY) as [ChallengeKind, Rules<unknown>][])
  for (const [name, f] of Object.entries(rules.api)) {
    const cur = GAME_FUNCTIONS.get(name);
    if (cur) cur.kinds.push(kind);
    else GAME_FUNCTIONS.set(name, { arity: f.arity, kinds: [kind] });
  }
export const CHALLENGE_ARITIES: [string, [number, number]][] = [
  ...Object.entries(HALL_FUNCTIONS),
  ...Object.entries(ARTIFACT_FUNCTIONS),
  ...[...GAME_FUNCTIONS]
    .filter(([n]) => n !== 'move' && n !== 'can_move')
    .map(([n, f]) => [n, f.arity] as [string, [number, number]]),
];

const C = () => CONFIG.challenges;
const statusEnum = (s: ChallengeStatus) => en('ChallengeState', s.charAt(0) + s.slice(1).toLowerCase());

export interface CallMeta {
  instructions: number;
  script: string;
}

export class ChallengeSystem {
  constructor(private readonly world: World) {}

  get state(): ChalState {
    return (this.world.state.chal ??= newChalState());
  }
  /** estado sem criar (para leitura barata no caminho quente) */
  get maybe(): ChalState | undefined {
    return this.world.state.chal;
  }
  active(adv = this.world.adventurerId): ActiveChallenge | null {
    return this.world.state.chal?.active[String(adv)] ?? null;
  }
  /** true se o aventureiro atual está num desafio (não processa nada) */
  inside(): boolean {
    const c = this.world.state.chal;
    return !!c && String(this.world.adventurerId) in c.active;
  }

  private ctx(a: ActiveChallenge): Ctx {
    return {
      tick: this.world.state.tick,
      artifact: a.artifact,
      costs: { sense: CONFIG.costs.sense, action: C().action },
    };
  }

  /** Simula eventos temporais e aplica prazo/fim. Determinístico: só depende do tick. */
  private sync(a: ActiveChallenge) {
    if (a.done) return;
    const rules = REGISTRY[a.kind];
    rules.catchUp?.(a.g, this.world.state.tick);
    const st = rules.status(a.g);
    if (st !== 'ACTIVE') {
      a.status = st;
      a.why = rules.reason?.(a.g) ?? '';
    } else if (a.deadline !== null && this.world.state.tick > a.deadline) {
      a.status = 'DEFEAT';
      a.why = 'O prazo da Ampulheta Arcana acabou.';
    }
    if (a.status !== 'ACTIVE') this.finish(a, a.status);
  }

  private deadline(a: ActiveChallenge): number {
    if (a.done) return Infinity;
    return Math.min(a.deadline === null ? Infinity : a.deadline + 1, REGISTRY[a.kind].due?.(a.g) ?? Infinity);
  }

  nextDue(): number {
    let due = Infinity;
    const active = this.maybe?.active;
    for (const id in active) due = Math.min(due, this.deadline(active[id]!));
    return due;
  }

  advance() {
    const w = this.world;
    const active = this.maybe?.active;
    for (const id in active) {
      const attempt = active[id]!;
      if (this.deadline(attempt) <= w.state.tick)
        w.asAdventurer(attempt.adventurer, () => this.sync(attempt));
    }
  }

  /** Locked? Motivo do bloqueio para um desafio (ou null). */
  lockReason(kind: ChallengeKind): string | null {
    const info = infoOf.get(kind)!;
    if (!this.world.has('challenge_hall')) return 'Aprenda o Salão dos Desafios.';
    if (!this.world.has(info.tech)) return `Exige o conhecimento ${info.tech}.`;
    if (kind === 'snake' && !this.state.artifacts.includes('snake_crown'))
      return 'Exige a Coroa da Serpente (forje com craft_artifact).';
    return null;
  }

  enter(kind: ChallengeKind, d: Difficulty, level: number, meta: CallMeta): { ok: boolean; message: string } {
    const w = this.world;
    const s = this.state;
    const id = String(w.adventurerId);
    if (s.active[id]) return { ok: false, message: 'Já está num desafio. Use leave_challenge() antes.' };
    const lock = this.lockReason(kind);
    if (lock) return { ok: false, message: lock };
    if (w.state.dun.active || w.state.enc?.active || w.state.training.active)
      return {
        ok: false,
        message: 'Saia da masmorra, do encontro ou do treino antes de entrar num desafio.',
      };
    if (w.state.hero.hp <= 0) return { ok: false, message: 'Recupere o aventureiro antes de entrar.' };
    const rules = REGISTRY[kind];
    const lv = rules.levels[d];
    if (level < 1 || level > lv.length)
      return { ok: false, message: `${DIFFICULTY_NAME[d]} tem ${lv.length} nível(is) neste desafio.` };
    const art = s.equipped && artifactDef(s.equipped)?.modifier ? s.equipped : null;
    if (art && !artifactDef(art)!.contexts.includes(kind))
      return {
        ok: false,
        message: `${artifactDef(art)!.name} não é compatível com ${infoOf.get(kind)!.name}. Use unequip_artifact().`,
      };
    const fee = C().entry[d];
    if (fee && !w.canAfford({ coins: fee }))
      return { ok: false, message: `A entrada custa ${fee} moedas livres.` };
    // semente derivada da campanha e do número da tentativa: sem RNG global, sem renderização
    const uid = s.next;
    const seed = (Math.imul(w.state.seed ^ 0x51ed27, 2654435761) ^ Math.imul(uid, 40503)) >>> 0;
    let g: unknown;
    try {
      g = rules.create(d, level, seed, art);
    } catch (e) {
      if (e instanceof ChallengeError) return { ok: false, message: e.message };
      throw e;
    }
    if (fee && !w.spend({ coins: fee }))
      return { ok: false, message: `A entrada custa ${fee} moedas livres.` };
    s.next++;
    const a: ActiveChallenge = {
      uid,
      kind,
      difficulty: d,
      level,
      seed,
      artifact: art,
      adventurer: w.adventurerId,
      start: w.state.tick,
      end: null,
      status: 'ACTIVE',
      done: false,
      actions: 0,
      invalid: 0,
      deadline: art === 'hourglass' ? w.state.tick + C().hourglass[d] : null,
      messages: 0,
      attempt: s.history.filter((h) => h.kind === kind && h.difficulty === d && h.level === level).length + 1,
      script: meta.script,
      instr0: meta.instructions,
      instr: meta.instructions,
      measurement: {
        instructions: 0,
        computeTicks: 0,
        gameplayTicks: 0,
        apiCalls: 0,
        restarts: 0,
        runs: meta.script ? 1 : 0,
      },
      g,
      why: '',
    };
    s.active[id] = a;
    rules.catchUp?.(g, w.state.tick);
    w.objDirty = true;
    w.chalObjective('chal_enter');
    return { ok: true, message: '' };
  }

  /** Entrega recompensas UMA vez e grava recorde/histórico. Abandono só paga escamas já conquistadas. */
  private finish(a: ActiveChallenge, result: 'VICTORY' | 'DEFEAT' | 'ABANDONED') {
    if (a.done) return;
    a.done = true;
    a.end = this.world.state.tick;
    const s = this.state;
    const w = this.world;
    const rules = REGISTRY[a.kind];
    const score = rules.score(a.g);
    const parts: string[] = [];
    if (result === 'VICTORY') {
      const first = `win|${a.kind}|${a.difficulty}|${a.level}`;
      if (!s.claims.includes(first)) {
        s.claims.push(first);
        const r = C().first[a.difficulty];
        const coins =
          (w.state.economyVersion ?? 1) >= 2 ? CONFIG.v2.challengeFirstCoins[a.difficulty] : r.coins;
        w.deposit('coins', coins);
        s.fragments += r.fragments;
        parts.push(`+${coins} moedas, +${r.fragments} fragmentos (primeira vitória)`);
      } else {
        const r = C().repeat[a.difficulty];
        w.deposit('coins', r);
        parts.push(`+${r} moedas`);
      }
      if (a.artifact) {
        const k = `mod|${a.kind}|${a.artifact}`;
        if (!s.claims.includes(k)) {
          s.claims.push(k);
          s.fragments += C().modifierFragments;
          parts.push(`+${C().modifierFragments} fragmentos (regra modificada)`);
          w.chalObjective('chal_modified');
        }
      }
      w.chalObjective('chal_first_win');
      w.chalObjective(`chal_${a.kind}` as never);
    }
    if (a.kind === 'snake') {
      const g = a.g as { w: number; body: unknown[] };
      const key = `${g.w}|${a.difficulty}`;
      const best = s.scaleBest[key] ?? 1;
      const len = g.body.length;
      if (len > best) {
        const gain = (len - best) * C().scalesPerLength[a.difficulty];
        s.scaleBest[key] = len;
        s.scales += gain;
        parts.push(`+${gain} escamas`);
        w.chalObjective('chal_scales');
      }
      if (len >= 2) w.chalObjective('chal_snake_orb');
      if (len >= 8) w.chalObjective('chal_snake_8');
      if (result === 'VICTORY') w.chalObjective('chal_snake_fill');
    }
    if (a.kind === 'circuits' && result === 'VICTORY') {
      w.chalObjective('chal_circuit');
      const lbl = rules.levels[a.difficulty][a.level - 1]?.label ?? '';
      if (/somador/i.test(lbl)) w.chalObjective('chal_adder');
    }
    if (a.kind === 'chess' && result === 'VICTORY')
      w.chalObjective(a.difficulty === 'apprentice' ? 'chal_mate1' : 'chal_mate2');
    if (a.kind === 'life' && result === 'VICTORY' && /oscila/i.test(a.why))
      w.chalObjective('chal_oscillator');
    if (a.kind === 'tetromino' && (a.g as { lines: number }).lines > 0) w.chalObjective('chal_lines');
    // recorde por configuração (dificuldade, nível e artefato separados)
    const baseKey = recordKey(a.kind, a.difficulty, a.level, a.artifact);
    const records = s.records;
    const rk = !a.measurement && records[baseKey]?.measurement ? baseKey + '|parcial' : baseKey;
    let old = s.records[rk];
    if (old && !old.measurement && a.measurement) {
      s.records[`${rk}|parcial`] = old;
      old = undefined;
    }
    const rec: ChallengeRecord = {
      kind: a.kind,
      difficulty: a.difficulty,
      level: a.level,
      artifact: a.artifact,
      seed: a.seed,
      score,
      ticks: a.end - a.start,
      instructions: a.measurement?.instructions ?? Math.max(0, a.instr - a.instr0),
      ...(a.measurement && { measurement: a.measurement }),
      actions: a.actions,
      invalidActions: a.invalid,
      adventurer: a.adventurer,
      result,
      script: a.script,
      tick: a.end,
    };
    const better = (x: ChallengeRecord, y: ChallengeRecord) =>
      (x.result === 'VICTORY' ? 1 : 0) - (y.result === 'VICTORY' ? 1 : 0) ||
      x.score - y.score ||
      y.ticks - x.ticks;
    if (!old || better(rec, old) > 0) {
      if (old && result === 'VICTORY' && old.result === 'VICTORY') {
        s.fragments += 1;
        parts.push('+1 fragmento (novo recorde)');
        w.chalObjective('chal_record');
      }
      s.records[rk] = rec;
    }
    s.history.push({
      uid: a.uid,
      kind: a.kind,
      difficulty: a.difficulty,
      level: a.level,
      artifact: a.artifact,
      adventurer: a.adventurer,
      start: a.start,
      end: a.end,
      status: result === 'VICTORY' ? 'COMPLETED' : result,
      score,
      rewards: parts.join(', '),
      ...(a.measurement && { measurement: a.measurement, actions: a.actions, invalidActions: a.invalid }),
    });
    if (s.history.length > C().historyLimit) s.history.splice(0, s.history.length - C().historyLimit);
    w.objDirty = true;
    w.emit({ type: 'CHALLENGE', tick: w.state.tick, kind: a.kind, result, score, rewards: parts.join(', ') });
  }

  /** Uma ação pode encerrar o desafio antes que a VM contabilize a instrução de fechamento. */
  finalizeMeasurement(a: ActiveChallenge) {
    if (!a.measurement) return;
    const record = this.maybe?.records[recordKey(a.kind, a.difficulty, a.level, a.artifact)];
    if (record?.measurement === a.measurement) record.instructions = a.measurement.instructions;
  }

  leave(): boolean {
    const s = this.state;
    const a = this.active();
    if (!a) return false;
    this.sync(a);
    if (!a.done) this.finish(a, 'ABANDONED');
    delete s.active[String(a.adventurer)];
    this.world.objDirty = true;
    return true;
  }

  /** Reinício seguro: encerra (sem recompensa repetível se não venceu) e abre outra tentativa igual. */
  restart(meta: CallMeta): { ok: boolean; message: string } {
    const a = this.active();
    if (!a) return { ok: false, message: 'Fora de um desafio.' };
    const { kind, difficulty, level, artifact } = a;
    const equipped = this.state.equipped;
    this.leave();
    this.state.equipped = artifact ?? equipped;
    const r = this.enter(kind, difficulty, level, meta);
    this.state.equipped = equipped;
    return r;
  }

  craft(id: string): { ok: boolean; message: string } {
    const def = artifactDef(id);
    const s = this.state;
    if (!def) return { ok: false, message: 'Artefato desconhecido.' };
    if (s.artifacts.includes(id)) return { ok: false, message: `${def.name} já foi forjado.` };
    const miss = def.requires.find((t) => !this.world.has(t));
    if (miss) return { ok: false, message: `Exige o conhecimento ${miss}.` };
    const c = def.cost;
    if (
      (c.scales ?? 0) > s.scales ||
      (c.fragments ?? 0) > s.fragments ||
      (c.coins && !this.world.spend({ coins: c.coins }))
    )
      return {
        ok: false,
        message: `Faltam materiais: ${c.coins ?? 0} moedas, ${c.scales ?? 0} escamas, ${c.fragments ?? 0} fragmentos.`,
      };
    s.scales -= c.scales ?? 0;
    s.fragments -= c.fragments ?? 0;
    s.artifacts.push(id);
    this.world.objDirty = true;
    this.world.chalObjective('chal_artifact');
    if (c.scales) this.world.chalObjective('chal_use_scales');
    return { ok: true, message: '' };
  }

  equip(id: string | null): { ok: boolean; message: string } {
    const s = this.state;
    if (id === null) {
      s.equipped = null;
      return { ok: true, message: '' };
    }
    const def = artifactDef(id);
    if (!def || !s.artifacts.includes(id))
      return { ok: false, message: 'Este artefato ainda não foi forjado.' };
    if (!def.modifier)
      return { ok: false, message: `${def.name} não é modificador: já vale sempre que for necessário.` };
    s.equipped = id;
    return { ok: true, message: '' };
  }

  /** Selo do Silêncio: custo extra de uma mensagem, ou erro se o limite acabou. */
  messageCost(): number {
    const a = this.active();
    if (!a || a.done || a.artifact !== 'silence_seal') return 0;
    if (a.messages >= C().silenceMessages)
      throw new ChallengeError(`Selo do Silêncio: só ${C().silenceMessages} mensagens por tentativa.`);
    a.messages++;
    return C().silenceCost;
  }

  /** Chamada de função de desafio vinda do host. `undefined` = o nome não é deste sistema. */
  call(name: string, args: Plain[], meta: CallMeta): { value: Plain; ticks: number } | undefined {
    const w = this.world;
    const sense = CONFIG.costs.sense;
    const a = this.active();
    if (a && !a.done) {
      a.instr = Math.max(a.instr, meta.instructions);
      if (meta.script) a.script = meta.script;
    }
    const kindArg = (v: Plain | undefined): ChallengeKind => {
      const c = typeof v === 'string' ? challengeByConstant(v) : undefined;
      if (!c) throw new ChallengeError(`${name}() espera um desafio, como Challenge.Sokoban.`);
      return c.kind;
    };
    const diffArg = (v: Plain | undefined): Difficulty => {
      const d = DIFFICULTIES.find((x) => x.charAt(0).toUpperCase() + x.slice(1) === v);
      if (!d) throw new ChallengeError(`${name}() espera uma dificuldade, como Difficulty.Apprentice.`);
      return d;
    };
    const levelArg = (v: Plain | undefined) => {
      if (v === undefined) return 1;
      if (typeof v !== 'number' || !Number.isInteger(v))
        throw new ChallengeError(`${name}(): o nível deve ser um inteiro.`);
      return v;
    };
    switch (name) {
      case 'get_challenges':
        return {
          value: CHALLENGES.map((c) => tup(en('Challenge', c.constant), this.lockReason(c.kind) === null)),
          ticks: sense,
        };
      case 'enter_challenge': {
        const r = this.enter(
          kindArg(args[0]),
          args.length > 1 ? diffArg(args[1]) : 'apprentice',
          levelArg(args[2]),
          meta,
        );
        if (!r.ok) throw new ChallengeError(r.message);
        return { value: true, ticks: C().enter };
      }
      case 'leave_challenge':
        return { value: this.leave(), ticks: C().leave };
      case 'restart_challenge': {
        const r = this.restart(meta);
        if (!r.ok) throw new ChallengeError(r.message);
        return { value: true, ticks: C().enter };
      }
      case 'get_challenge_state': {
        if (!a) return { value: statusEnum('AVAILABLE'), ticks: sense };
        this.sync(a);
        return { value: statusEnum(a.status), ticks: sense };
      }
      case 'get_challenge_score':
        if (a) this.sync(a);
        return { value: a ? REGISTRY[a.kind].score(a.g) : null, ticks: sense };
      case 'get_challenge_type':
        return { value: a ? en('Challenge', infoOf.get(a.kind)!.constant) : null, ticks: sense };
      case 'get_challenge_deadline':
        return { value: a?.deadline ?? null, ticks: sense };
      case 'get_board_size': {
        if (!a) return { value: null, ticks: sense };
        const v = REGISTRY[a.kind].view(a.g) as { w?: number; h?: number };
        return { value: v.w !== undefined ? tup(v.w, v.h ?? v.w) : null, ticks: sense };
      }
      case 'get_challenge_record': {
        const kind = kindArg(args[0]);
        const d = args.length > 1 ? diffArg(args[1]) : 'apprentice';
        const r = this.state.records[recordKey(kind, d, levelArg(args[2]), null)];
        return { value: r ? r.score : null, ticks: sense };
      }
      case 'get_scales':
        return { value: this.maybe?.scales ?? 0, ticks: sense };
      case 'get_fragments':
        return { value: this.maybe?.fragments ?? 0, ticks: sense };
      case 'get_artifacts':
        return {
          value: (this.maybe?.artifacts ?? []).map((id) => en('Artifact', artifactDef(id)!.constant)),
          ticks: sense,
        };
      case 'craft_artifact':
      case 'equip_artifact': {
        const def = typeof args[0] === 'string' ? ARTIFACTS.find((x) => x.constant === args[0]) : undefined;
        if (!def) throw new ChallengeError(`${name}() espera um artefato, como Artifact.SnakeCrown.`);
        if (a && name === 'equip_artifact') throw new ChallengeError('Troque de artefato fora do desafio.');
        const r = name === 'craft_artifact' ? this.craft(def.id) : this.equip(def.id);
        return { value: r.ok, ticks: r.ok ? C().enter : 1 };
      }
      case 'unequip_artifact':
        if (a) throw new ChallengeError('Troque de artefato fora do desafio.');
        return { value: this.equip(null).ok, ticks: sense };
      case 'get_active_artifact': {
        const id = a ? a.artifact : (this.maybe?.equipped ?? null);
        return { value: id ? en('Artifact', artifactDef(id)!.constant) : null, ticks: sense };
      }
      case 'get_direction_transform': {
        const d = dirArg(name, args[0]);
        const moves = a ? ((a.g as { moves?: number }).moves ?? 0) : 0;
        return { value: en('Direction', transformDir(d, a?.artifact ?? null, moves)), ticks: sense };
      }
    }
    const f = GAME_FUNCTIONS.get(name);
    if (!f) return undefined;
    if (!a) {
      if (name === 'move' || name === 'can_move') return undefined; // fora de desafio: movimento normal
      throw new ChallengeError(
        `${name}() só funciona dentro de um desafio (${f.kinds.map((k) => infoOf.get(k)!.name).join(', ')}).`,
      );
    }
    const rules = REGISTRY[a.kind];
    const fn = rules.api[name];
    if (!fn) {
      if (name === 'move' || name === 'can_move')
        throw new ChallengeError(
          `${name}() não existe em ${infoOf.get(a.kind)!.name}. Consulte o Grimório do desafio.`,
        );
      throw new ChallengeError(
        `${name}() pertence a ${f.kinds.map((k) => infoOf.get(k)!.name).join(', ')}, não a ${infoOf.get(a.kind)!.name}.`,
      );
    }
    this.sync(a);
    if (a.done && fn.acts)
      throw new ChallengeError(
        `A tentativa terminou (${a.status === 'VICTORY' ? 'vitória' : 'derrota'}). Use leave_challenge().`,
      );
    let value: Plain;
    try {
      value = fn.fn(a.g, args, this.ctx(a));
    } catch (error) {
      if (fn.acts && error instanceof ChallengeError) {
        a.actions++;
        a.invalid++;
      }
      throw error;
    }
    if (fn.acts) {
      a.actions++;
      if (value === false || value === null) a.invalid++;
    }
    this.sync(a);
    w.objDirty = true;
    const ticks = fn.cost === 'sense' ? sense : fn.cost === 'action' ? C().action : fn.cost;
    return { value, ticks };
  }

  /** Visão segura de um desafio para a interface (sem informação oculta). */
  view(adv: number) {
    const a = this.world.state.chal?.active[String(adv)];
    if (!a) return null;
    // a interface nunca simula o estado autoritativo: calcula a visão numa cópia
    const g = structuredClone(a.g);
    const rules = REGISTRY[a.kind];
    if (!a.done) rules.catchUp?.(g, this.world.state.tick);
    const status = a.done ? a.status : rules.status(g);
    const expired = status === 'ACTIVE' && a.deadline !== null && this.world.state.tick > a.deadline;
    return {
      uid: a.uid,
      kind: a.kind,
      difficulty: a.difficulty,
      level: a.level,
      artifact: a.artifact,
      status: expired ? 'DEFEAT' : status,
      done: a.done,
      score: rules.score(g),
      start: a.start,
      deadline: a.deadline,
      actions: a.actions,
      why: expired ? 'O prazo da Ampulheta Arcana acabou.' : a.why || rules.reason?.(g) || '',
      board: rules.view(g),
    };
  }
}

/** Estado para fora do motor (interface, save): sem posições ocultas. Sem desafio de runas ativo, devolve o próprio estado. */
export function publicWorld(state: WorldState): WorldState {
  const c = state.chal;
  if (!c || !Object.values(c.active).some((a) => a.kind === 'runes')) return state;
  const active = Object.fromEntries(
    Object.entries(c.active).map(([k, a]) => [
      k,
      a.kind === 'runes' ? { ...a, g: hideRunes(a.g as RunesGame) } : a,
    ]),
  );
  return { ...state, chal: { ...c, active } };
}
