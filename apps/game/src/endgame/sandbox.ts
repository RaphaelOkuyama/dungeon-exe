import { RESOURCE_IDS, generateValid, techById, validate, type DunObj, type DunSite } from '@dungeon/engine';
import { z } from 'zod';
import { AVAILABLE_LANGUAGES } from '@dungeon/scripting';
import { buildScenario, scenarioById } from '../lab/scenarios';
import { METRICS } from '../lab/labRun';
import { runIntegration } from '../lab/testing';

const limit = 64_000;
const objectives = [
  'ticks',
  'instructions',
  'coinsGained',
  'jellyGained',
  'kills',
  'moves',
  'dungeonClears',
  'hp',
  'energy',
  'delivered',
  'challengeWins',
  'deadlocks',
] as const;
export const SandboxSchema = z
  .object({
    formatVersion: z.literal(1),
    language: z.enum(AVAILABLE_LANGUAGES),
    name: z.string().trim().min(1).max(60),
    description: z.string().max(800),
    scenario: z
      .string()
      .max(60)
      .refine((id) => !!scenarioById(id), 'Cenário desconhecido.'),
    seed: z.number().int().min(0).max(0x7fffffff),
    arena: z.number().int().min(1).max(8).optional(),
    agents: z.number().int().min(1).max(32),
    facilities: z.number().int().min(1).max(30).optional(),
    resources: z.partialRecord(z.enum(RESOURCE_IDS), z.number().int().min(0).max(1_000_000)).optional(),
    technologies: z
      .array(z.string().refine((id) => !!techById(id)))
      .max(200)
      .optional(),
    map: z
      .array(
        z
          .string()
          .regex(/^[#.SE~rKD^AB]+$/)
          .min(5)
          .max(32),
      )
      .min(5)
      .max(32)
      .optional(),
    objectives: z
      .array(
        z
          .object({
            metric: z.enum(objectives),
            op: z.enum(['>=', '<=', '==']),
            value: z.number().int().min(-1_000_000).max(1_000_000),
          })
          .strict(),
      )
      .min(1)
      .max(12),
    limits: z
      .object({
        ticks: z.number().int().min(1).max(360_000),
        instructions: z.number().int().min(1).max(400_000),
      })
      .strict(),
  })
  .strict()
  .refine(
    (s) =>
      (!s.map || (s.scenario === 'maze' && s.agents === 1)) &&
      (!s.scenario.startsWith('challenge-') || s.agents === 1),
    'Mapa editável e minijogos usam um aventureiro.',
  );
export type SandboxChallenge = z.infer<typeof SandboxSchema>;

export const SANDBOX_PRESET: SandboxChallenge = {
  formatVersion: 1,
  language: 'python',
  name: 'Patrulha da guilda',
  description: 'Cada agente ajuda a visitar a arena.',
  scenario: 'concurrency',
  seed: 13,
  arena: 3,
  agents: 2,
  objectives: [{ metric: 'moves', op: '>=', value: 6 }],
  limits: { ticks: 2_000, instructions: 1_000 },
};

function editedDungeon(rows: string[], seed: number): DunSite {
  const w = rows[0]!.length;
  if (rows.some((line) => line.length !== w))
    throw new Error('Todas as linhas do mapa devem ter a mesma largura.');
  const h = rows.length;
  const text = rows.join('');
  const positions = (symbol: string) => [...text].flatMap((c, i) => (c === symbol ? [i] : []));
  const coordinate = (i: number): [number, number] => [i % w, Math.floor(i / w)];
  const entries = positions('S');
  const exits = positions('E');
  if (entries.length !== 1 || exits.length !== 1) throw new Error('Use uma entrada S e uma saída E.');
  if (
    positions('K').length > 9 ||
    positions('D').length > positions('K').length ||
    positions('A').length !== positions('B').length ||
    positions('A').length > 1 ||
    positions('^').length > 12
  )
    throw new Error('Confira as quantidades de chaves, portas, portais e armadilhas.');
  const template = generateValid('crypt', 'crypt', seed).site;
  if (!template) throw new Error('O gerador de masmorras recusou a semente.');
  const entry = coordinate(entries[0]!);
  const exit = coordinate(exits[0]!);
  const symbols: Record<string, DunObj['kind']> = {
    S: 'entry',
    E: 'exit',
    K: 'key',
    D: 'door',
    '^': 'trap',
    A: 'portal',
    B: 'portal',
  };
  const objs = [...text].flatMap((symbol, index) => {
    const kind = symbols[symbol];
    if (!kind) return [];
    const [x, y] = coordinate(index);
    const o: DunObj = {
      id: index + 1,
      kind,
      x,
      y,
      s: 0,
      p:
        kind === 'key'
          ? { color: 1 }
          : kind === 'door'
            ? { lock: 1 }
            : kind === 'trap'
              ? { period: 120, warn: 30, active: 25, damage: 4 }
              : {},
    };
    if (kind === 'trap') o.sub = 'spikes';
    if (kind === 'portal') o.l = [positions(symbol === 'A' ? 'B' : 'A')[0]! + 1];
    return [o];
  });
  const site: DunSite = {
    ...template,
    w,
    h,
    entry,
    exit,
    hx: entry[0],
    hy: entry[1],
    terr: text.replace(/[SEKD^AB]/g, '.').replaceAll('~', 'w'),
    disc: '0'.repeat(w * h),
    objs,
    seen: {},
    claimed: [],
    keys: [],
    mino: null,
    prog: {},
  };
  const check = validate(site);
  if (!check.ok) throw new Error(check.reason ?? 'Mapa sem rota estruturalmente válida.');
  return site;
}

export function parseSandbox(text: string): SandboxChallenge {
  if (text.length > limit) throw new Error('O arquivo excede 64.000 caracteres.');
  const input = JSON.parse(text) as unknown;
  const parsed = SandboxSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0]!;
    throw new Error((issue.path.join('.') || 'Arquivo') + ' · ' + issue.message);
  }
  if (parsed.data.map) editedDungeon(parsed.data.map, parsed.data.seed);
  return parsed.data;
}

export function sandboxWorld(s: SandboxChallenge) {
  const world = buildScenario(s.scenario, {
    seed: s.seed,
    agents: s.agents,
    arena: s.arena,
    facilities: s.facilities,
  });
  Object.assign(world, s.resources);
  if (s.technologies) world.techs = [...new Set(s.technologies)];
  if (s.map) world.dun.sites['crypt'] = editedDungeon(s.map, s.seed);
  if (s.agents !== (world.guild?.members.length ?? 0) + 1)
    throw new Error(
      'Este cenário usa uma quantidade diferente de aventureiros. Escolha o cenário concorrente ou industrial.',
    );
  return world;
}

export function runSandbox(text: string, scripts: string[]) {
  const challenge = parseSandbox(text);
  if (
    !Array.isArray(scripts) ||
    scripts.length !== challenge.agents ||
    scripts.some((script) => typeof script !== 'string' || script.length > 20_000)
  )
    throw new Error('Forneça um script válido para cada aventureiro.');
  return runIntegration(
    {
      id: challenge.name,
      language: challenge.language,
      seed: challenge.seed,
      world: () => sandboxWorld(challenge),
    },
    scripts,
    challenge.objectives.filter((objective) => Object.hasOwn(METRICS, objective.metric)),
    {
      budget: challenge.limits,
      until: challenge.objectives.some((a) => a.metric === 'ticks' && a.op === '>=') ? 'budget' : 'done',
    },
  );
}
