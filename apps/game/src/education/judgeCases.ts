import { RESOURCE_IDS, type GameEvent, type WorldState } from '@dungeon/engine';
import type { HostReply, Value } from '@dungeon/scripting';
import { boundary } from '../runtime/gameplayApi';
import type { LabRun } from '../lab/labRun';
import { TESTED_TARIFF, type Contract, type Input, type PublicCase } from './catalog';
import { SUSTAIN_DRIFT, SUSTAIN_STOCK, SUSTAIN_WINDOW } from './sustainability';

// Apenas o Worker do juiz importa este módulo. Nenhum objeto de caso é publicado.
const examples: Record<string, [Input[], Input][]> = {
  'orcamento-de-lotes': [
    [[[6, 3, 2], 0], 0],
    [[[], 100], 0],
    [[[1, 1, 2, 5, 4, 6], 8], 4],
  ],
  dobro: [
    [[-13], -26],
    [[0], 0],
    [[101], 202],
  ],
  sinal: [
    [[0], 0],
    [[17], 1],
    [[-391], -1],
  ],
  'soma-ate': [
    [[0], 0],
    [[11], 66],
    [[1], 1],
  ],
  custo: [
    [[5], 15],
    [[6], 17],
    [[0], 0],
    [[31], 67],
  ],
  'prova-fundamentos': [
    [[0, 91], 0],
    [[6, 21], 6],
    [[7, 2], 1],
    [[9, 9], 3],
  ],
  positivos: [
    [[[]], []],
    [[[-5, 0]], []],
    [[[7, 0, 7, 3, -4]], [7, 7, 3]],
  ],
  frequencias: [
    [[[]], {}],
    [[['m', 'm', 'b', 'c']], { m: 2, b: 1, c: 1 }],
    [[['z']], { z: 1 }],
  ],
  distintos: [
    [[[]], 0],
    [[[8, 8, 8]], 1],
    [[[5, -1, 3, 2, -1]], 4],
  ],
  pilha: [
    [[''], true],
    [['([)]'], false],
    [['([]'], false],
    [['][]'], false],
  ],
  'prova-estruturas': [
    [
      [['m', 'm', 'n', 'p'], 3],
      ['m', 'n', 'p'],
    ],
    [[['d'], 0], []],
    [[[], 90], []],
  ],
  ordenar: [
    [[[]], []],
    [[[0, -3, 4, -3, 2]], [-3, -3, 0, 2, 4]],
    [[[14]], [14]],
  ],
  busca: [
    [[[], 3], -1],
    [[[-7, 1, 1, 1], 1], 1],
    [[[1, 2, 3, 4], 7], -1],
  ],
  alcance: [
    [[[[], [1]], 0], 1],
    [[[[2, 1], [2], [0], [2]], 0], 3],
    [[[[1], [], [3], [3]], 2], 2],
  ],
  distancia: [
    [[[[1], [0], []], 0, 2], -1],
    [[[[]], 0, 0], 0],
    [[[[1, 2], [2], []], 0, 2], 1],
  ],
  'prova-algoritmos': [
    [
      [
        [
          [
            [1, 6],
            [2, 4],
          ],
          [[3, 1]],
          [
            [1, 1],
            [3, 45],
          ],
          [],
        ],
        0,
        3,
      ],
      6,
    ],
    [[[[[1, 7]], [], []], 0, 2], -1],
    [[[[]], 0, 0], 0],
  ],
  priorizar: [
    [[[]], -1],
    [
      [
        [
          [1, -7],
          [9, -7],
          [4, -8],
        ],
      ],
      1,
    ],
    [
      [
        [
          [8, 0],
          [4, 9],
        ],
      ],
      4,
    ],
  ],
  corrigir: [
    [[[]], 0],
    [[[-8, -7, -8, 7, 4]], -12],
    [[[0, 5, 2]], 2],
  ],
  otimizar: [
    [[0], 0],
    [[18_637], 173_678_203],
    [[50_321], 1_266_126_681],
  ],
};

const tariff = TESTED_TARIFF;
export const MUTATIONS = [
  tariff.replace('15 + 2 * (q - 5)', '3 * q'),
  tariff.replace('q <= 5', 'q <= 4').replace('15 + 2 * (q - 5)', '12 + 2 * (q - 4)'),
  tariff.replace('return 3 * q', 'return max(1, 3 * q)'),
];
export const CORRECT_TARIFF = tariff;

export function privateCases(contract: Contract): PublicCase[] {
  if (contract.modality === 'Função') {
    const data = examples[contract.id];
    if (!data) throw new Error('Contrato de função sem casos de avaliação.');
    return data.map(([args, output], i) => ({
      ...contract.cases[0]!,
      label: '',
      seed: 36263 + i,
      args,
      output,
    }));
  }
  if (contract.modality === 'Testes') return [];
  return contract.cases.flatMap((source) =>
    [19079, 58451].map((seed, i) => {
      const params = { ...source.params };
      if (params.lotes !== undefined && contract.id !== 'prova-sistemas') params.lotes += i + 1;
      if (params.saldo !== undefined) params.saldo += i + 1;
      if (contract.id === 'rocket' && params.sala !== undefined) params.sala += i + 1;
      if (params.etapa === 3) params.lotes = (params.lotes ?? 0) * (i + 3);
      return { ...source, label: '', seed, params };
    }),
  );
}

export interface Evidence {
  increments: number[];
  locks: number[];
  sent: boolean;
  received: boolean;
  produced: number;
  resolved: number;
  resets: number;
  supply: {
    coreHarvest: number;
    earlyPotions: number;
    latePotions: number;
    charges: number;
    gel: number;
    lateStart?: Partial<Record<keyof typeof SUSTAIN_DRIFT, number>>;
  };
  violation: string | undefined;
}

export function observeEvents(
  contract: Contract,
  run: LabRun,
  evidence: Evidence,
  batch: readonly GameEvent[],
) {
  if (contract.id !== 'cadeia-renovavel') return;
  const { supply } = evidence;
  for (const event of batch) {
    if (event.type === 'RESOURCE_COLLECTED') supply.coreHarvest += event.extra?.cores ?? 0;
    if (event.type !== 'BASE_CHANGED' || event.kind !== 'collected' || !event.id) continue;
    const job = run.world.base.job(event.id);
    if (job?.recipe === 'arcane_charge') supply.charges++;
    if (job?.recipe === 'concentrated_gel') supply.gel++;
    if (job?.recipe === 'travel_rations') {
      const elapsed = event.tick - run.initial.tick;
      if (elapsed < SUSTAIN_WINDOW / 3) supply.earlyPotions++;
      if (elapsed >= (SUSTAIN_WINDOW * 2) / 3) supply.latePotions++;
    }
  }
}

const economyChanges = new Set([
  'buy',
  'unlock',
  'upgrade',
  'spend_points',
  'sell',
  'trade',
  'recruit_adventurer',
]);
export function observe(
  contract: Contract,
  c: PublicCase,
  evidence: Evidence,
  id: number,
  name: string,
  args: readonly Value[],
  reply: HostReply,
  world: WorldState,
) {
  if (
    contract.id === 'vez-da-guilda' &&
    name === 'atomic_add' &&
    args[0] === 'protegido' &&
    args[1] === 1 &&
    typeof reply.value === 'number' &&
    world.guild?.services?.locks.some(
      (lock) => lock.key === 'L:forja' && lock.owners.some((owner) => owner.actor === id),
    )
  ) {
    evidence.locks[id - 1] = (evidence.locks[id - 1] ?? 0) + 1;
  }
  if (contract.modality === 'Função' && name !== 'trace_value' && name !== 'print')
    evidence.violation = 'Neste contrato a função calcula o retorno sem consultar nem alterar o mundo.';
  if (economyChanges.has(name) || name === 'leave_challenge' || name === 'enter_challenge')
    evidence.violation = 'A API usada troca a situação inicial ou concede recursos fora do objetivo.';
  if (name === 'restart_challenge' && (contract.id !== 'desafio-chess' || ++evidence.resets > 48))
    evidence.violation = 'O contrato não autoriza este reinício.';
  if (
    contract.id === 'cadeia-renovavel' &&
    ['market_buy', 'dismantle_facility', 'enter_dungeon', 'enter_encounter'].includes(name)
  )
    evidence.violation = 'Produza os insumos na planta e na arena, sem comprar ou desmontar instalações.';
  const q = c.params?.lotes;
  if (name === 'atomic_add' && args[0] === 'lotes' && args[1] === 1 && typeof reply.value === 'number')
    evidence.increments[id - 1] = (evidence.increments[id - 1] ?? 0) + 1;
  if (id === 1 && name === 'send_message' && args[0] === 2 && args[1] === q && reply.value)
    evidence.sent = true;
  if (id === 2 && (name === 'receive_message' || name === 'wait_message') && sentBy(reply.value, 1, q))
    evidence.received = true;
  if (id === 1 && name === 'enqueue_task' && args[0] === 'lote' && typeof reply.value === 'number')
    evidence.produced++;
  if (id === 2 && name === 'complete_task' && reply.value === true) evidence.resolved++;
}

export function invariant(contract: Contract, run: LabRun, evidence: Evidence): string | undefined {
  if (evidence.violation) return evidence.violation;
  if (RESOURCE_IDS.some((resource) => run.world.stock(resource) < 0)) return 'Um estoque ficou negativo.';
  if (contract.id === 'prova-sistemas' && run.world.state.energy < 20)
    return 'A reserva mínima de energia foi violada.';
  if (contract.id === 'cadeia-renovavel' && run.tick - run.initial.tick >= (SUSTAIN_WINDOW * 2) / 3) {
    const w = run.world.state;
    evidence.supply.lateStart ??= Object.fromEntries(
      Object.keys(SUSTAIN_DRIFT).map((key) => [key, w[key as keyof typeof SUSTAIN_DRIFT]]),
    );
    if (Object.entries(SUSTAIN_STOCK).some(([key, floor]) => w[key as keyof typeof SUSTAIN_STOCK] < floor))
      return 'Um estoque mínimo no último terço foi violado.';
  }
  return undefined;
}

export function objective(contract: Contract, c: PublicCase, run: LabRun, e: Evidence): string | undefined {
  const w = run.world.state;
  const stats = run.guild.primary.stats;
  const q = c.params?.lotes ?? 1;
  const jobs = (w.base?.jobs ?? []).filter((j) => j.state === 'COMPLETED' && j.recipe === 'concentrated_gel');
  const collected = w.jelly > run.initial.jelly;
  const alive = w.hero.hp > 0 && (w.guild?.members.every((m) => m.hero.hp > 0) ?? true);
  const fail = (ok: boolean, message: string) => (ok ? undefined : message);
  const memory = (key: string) => run.world.guildServices.read(key);
  if (contract.id.startsWith('desafio-')) {
    const kind = contract.id.slice('desafio-'.length);
    const view = run.world.chal.view(1);
    const won = w.chal?.history.some((entry) => entry.kind === kind && entry.status === 'COMPLETED') ?? false;
    if (kind === 'tetromino') return fail((view?.score ?? 0) >= 100, 'Complete e pontue ao menos uma linha.');
    if (kind === 'runes')
      return fail(
        (view?.score ?? 0) >= 12 && view?.status !== 'DEFEAT',
        'Revele doze casas seguras sem detonar uma runa.',
      );
    return fail(won, 'Complete o tabuleiro.');
  }
  switch (contract.id) {
    case 'cartografia-criptas':
      return fail((w.dun.sites['crypt']?.completed ?? 0) > 0 && alive, 'Alcance a saída da Cripta.');
    case 'cavernas-ponderadas':
      return fail(
        (w.dun.sites['crystal']?.disc.split('1').length ?? 0) > 35 && w.dun.active === null && alive,
        'Mapeie 35 células e volte vivo das Cavernas.',
      );
    case 'escaramuca-tatica':
      return fail((w.encMeta.done['skirmish']?.wins ?? 0) > 0 && alive, 'Vença toda a Escaramuça.');
    case 'capturar-ladrao':
      return fail(
        (w.encMeta.done['goblin_raid']?.wins ?? 0) > 0 && stats.foeKills > 0 && alive,
        'Intercepte o Goblin antes que escape.',
      );
    case 'vez-da-guilda':
      return fail(
        e.locks[0] === 1 &&
          e.locks[1] === 1 &&
          memory('protegido') === 2 &&
          !w.guild?.services?.locks.some((lock) => lock.owners.length > 0),
        'Os dois agentes devem escrever sob a trava e liberá-la.',
      );
    case 'mapa-cooperativo':
      return fail(
        alive && run.guild.members.every((m) => m.session.stats.visited.length >= 5),
        'Cada agente deve contribuir para mapear a arena.',
      );
    case 'carga-hidraulica':
      return fail(
        w.energy >= run.initial.energy + 8 &&
          !!w.base?.jobs?.some((j) => j.recipe === 'arcane_charge' && j.state === 'COMPLETED'),
        'Entregue uma carga e confirme o aumento de energia.',
      );
    case 'refino-em-cascata':
      return fail(
        jobs.length > 0 &&
          !!w.base?.jobs?.some((j) => j.recipe === 'bone_alloy' && j.state === 'COMPLETED') &&
          !w.base?.jobs?.some((j) => j.state === 'READY' || j.state === 'WAITING_OUTPUT'),
        'Colha a liga e esvazie o buffer.',
      );
    case 'repor-pocoes':
      return fail(
        (w.bag['minor_health'] ?? 0) >= q && w.jelly >= 100,
        'Fabrique as poções e preserve a reserva de gelatina.',
      );
    case 'cadeia-renovavel': {
      const { coreHarvest, earlyPotions, latePotions, charges, gel, lateStart } = e.supply;
      if (run.tick - run.initial.tick < SUSTAIN_WINDOW) return 'Complete toda a janela de produção.';
      const stable = Object.entries(SUSTAIN_DRIFT).every(([key, allowed]) => {
        const resource = key as keyof typeof SUSTAIN_DRIFT;
        return w[resource] - (lateStart?.[resource] ?? 0) >= allowed;
      });
      return fail(
        coreHarvest > 0 && earlyPotions > 0 && latePotions > 0 && charges > 0 && gel > 0 && stable,
        'Renove os núcleos, entregue no primeiro e no último terços e mantenha os estoques.',
      );
    }
    case 'estado-slime':
      return fail(
        stats.kills > 0 && collected && alive,
        'Derrote um slime, recolha sua gelatina e sobreviva.',
      );
    case 'combate-limpo':
      return fail(
        stats.kills >= q && stats.invalidAttacks === 0 && alive,
        'Faltaram abates limpos ou sobrevivência.',
      );
    case 'patrulha':
      return fail(stats.visited.length >= q, 'Visite mais posições distintas.');
    case 'prova-estrategia':
      return fail(
        w.coins >= (c.params?.saldo ?? 9001) && collected && alive,
        'Alcance a meta de moedas, gelatina e vida.',
      );
    case 'contador':
      return fail(
        e.increments[0] === q && e.increments[1] === q && memory('lotes') === 2 * q,
        'Os dois agentes precisam contribuir com a quantidade exata.',
      );
    case 'sinal-guilda':
      return fail(
        e.sent && e.received && memory('recebido') === q && memory('enviado') === q,
        'Envie, receba e confirme a quantidade.',
      );
    case 'fila-guilda':
      return fail(
        e.produced === q &&
          e.resolved === q &&
          w.guild?.services?.tasks.filter((t) => t.queue === 'lote' && t.status === 'COMPLETED').length === q,
        'O produtor deve criar todos os lotes e o consumidor deve concluir cada tarefa.',
      );
    case 'refinaria':
      return fail(jobs.length >= q, 'A produção precisa ser recolhida antes do fim.');
    case 'prova-sistemas':
      return fail(
        jobs.length >= q && jobs.some((j) => j.actor === 1) && jobs.some((j) => j.actor === 2) && alive,
        'Falta uma entrega válida de um dos agentes.',
      );
    case 'rocket':
      return fail(
        w.chal?.history.some((a) => a.kind === 'circuits' && a.status === 'COMPLETED') ?? false,
        'O tabuleiro permanece incompleto.',
      );
    case 'prova-engenharia':
      if (c.params?.etapa === 2)
        return fail(
          alive && run.guild.members.every((m) => m.session.stats.visited.length >= q),
          'Os dois agentes precisam mapear a quantidade de posições solicitada.',
        );
      if (c.params?.etapa === 3) {
        const sum = (q * (q + 1)) / 2;
        return fail(
          memory('soma') === sum &&
            memory('validado') === sum &&
            run.asserts.some((a) => a.agent === 2 && a.ok) &&
            run.instructions() <= 350,
          'Valide a soma com os dois agentes dentro do orçamento de 350 instruções.',
        );
      }
      return fail(
        w.coins >= (c.params?.saldo ?? 9001) &&
          stats.validCollects > 0 &&
          jobs.filter((j) => j.actor === 2).length >= q &&
          alive,
        'Colete moedas e entregue a produção, mantendo os agentes vivos.',
      );
    default:
      throw new Error('Contrato de simulação sem objetivo.');
  }
}

/** Mensagem recebida, lida pela fronteira neutra: `(remetente, conteúdo)` em qualquer linguagem. */
function sentBy(value: Value, sender: number, content: unknown): boolean {
  if (value === null) return false;
  const message = boundary(value);
  return (
    !!message &&
    typeof message === 'object' &&
    message.kind === 'tuple' &&
    message.items[0] === sender &&
    message.items[1] === content
  );
}
