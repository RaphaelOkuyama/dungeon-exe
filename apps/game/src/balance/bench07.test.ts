import { writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { TECHS, createWorldState, generateValid, validate, type DunKind } from '@dungeon/engine';
import { Session } from '../runtime/session';
import { runDungeon } from './dun07';
import { strategy07 } from './strategies07';
import { runEncounter, KIT } from './enc06';
import { stratH } from './strategies06';
import { BASIC } from './fight07';
import { evadeMaze } from './evasion07';

/**
 * Benchmarks da 07 (BENCH07=1): baseline para a 08. Mesma máquina, aquecimento 1 + 5 repetições, mediana (mín–máx).
 * Exploração/combate: ticks simulados por segundo e instruções por segundo de execuções completas (Session real).
 * Motor: geração/validação/visibilidade por segundo. Interpretador: algoritmos em Python puro (sem chamadas ao jogo).
 */
const REP = 5;
const stat = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return { med: s[Math.floor(s.length / 2)]!, min: s[0]!, max: s.at(-1)! };
};
const fmt = (x: { med: number; min: number; max: number }, d = 0) =>
  `${x.med.toFixed(d)} (${x.min.toFixed(d)}–${x.max.toFixed(d)})`;
function measure(fn: () => { ticks: number; instr: number; ms: number }) {
  fn();
  const runs = Array.from({ length: REP }, fn);
  return {
    tps: stat(runs.map((r) => r.ticks / (r.ms / 1000))),
    ips: stat(runs.map((r) => r.instr / (r.ms / 1000))),
    ms: stat(runs.map((r) => r.ms)),
    ticks: runs[0]!.ticks,
  };
}

const ALG = (name: string) => {
  // grade 10×10 em dicionário (profundidade da DFS recursiva < 128); cada algoritmo roda 3 vezes (pior caso de coleções ~200 itens, abaixo do limite de 1000)
  const grid = `N = 10
cells = {}
for x in range(N):
    for y in range(N):
        if (x * 7 + y * 3) % 11 != 0:
            cells[(x, y)] = 1 + (x * y) % 3
DIRS = [(1, 0), (0, 1), (-1, 0), (0, -1)]
`;
  const algs: Record<string, string> = {
    dfs_iter: `def run():
    seen = set()
    st = [(0, 1)]
    while len(st) > 0:
        c = st.pop()
        if c in seen:
            continue
        seen.add(c)
        for d in DIRS:
            nb = (c[0] + d[0], c[1] + d[1])
            if nb in cells and nb not in seen:
                st.append(nb)
    return len(seen)
`,
    dfs_rec: `seen = set()
def go(c):
    seen.add(c)
    for d in DIRS:
        nb = (c[0] + d[0], c[1] + d[1])
        if nb in cells and nb not in seen:
            go(nb)
def run():
    seen.clear()
    go((0, 1))
    return len(seen)
`,
    bfs: `def run():
    dist = {(0, 1): 0}
    q = [(0, 1)]
    i = 0
    while i < len(q):
        c = q[i]
        i = i + 1
        for d in DIRS:
            nb = (c[0] + d[0], c[1] + d[1])
            if nb in cells and nb not in dist:
                dist[nb] = dist[c] + 1
                q.append(nb)
    return len(dist)
`,
    dijkstra: `def run():
    dist = {(0, 1): 0}
    done = set()
    open_list = {(0, 1): 0}
    while len(open_list) > 0:
        c = min(open_list, key=None) if False else None
        best = None
        for k in open_list:
            if best == None or open_list[k] < open_list[best]:
                best = k
        g = open_list.pop(best)
        done.add(best)
        for d in DIRS:
            nb = (best[0] + d[0], best[1] + d[1])
            if nb in cells and nb not in done:
                ng = g + cells[nb]
                if nb not in dist or ng < dist[nb]:
                    dist[nb] = ng
                    open_list[nb] = ng
    return len(done)
`,
    astar: `GOAL = (N - 1, N - 2)
def run():
    dist = {(0, 1): 0}
    done = set()
    open_list = {(0, 1): 0}
    while len(open_list) > 0:
        best = None
        bf = 0
        for k in open_list:
            f = open_list[k] + abs(k[0] - GOAL[0]) + abs(k[1] - GOAL[1])
            if best == None or f < bf:
                best = k
                bf = f
        g = open_list.pop(best)
        done.add(best)
        if best == GOAL:
            break
        for d in DIRS:
            nb = (best[0] + d[0], best[1] + d[1])
            if nb in cells and nb not in done:
                ng = g + cells[nb]
                if nb not in dist or ng < dist[nb]:
                    dist[nb] = ng
                    open_list[nb] = ng
    return len(done)
`,
    colecoes: `def run():
    a = []
    for i in range(900):
        a.append((i * 37) % 101)
    b = sorted(a)
    s = set(a)
    d = {}
    for v in a:
        d[v] = d.get(v, 0) + 1
    return len(b) + len(s) + len(d)
`,
  };
  return (
    grid +
    algs[name]!.replace('        c = min(open_list, key=None) if False else None\n', '') +
    'for k in range(3):\n    print(run())\n'
  );
};

function runScript(code: string) {
  const st = createWorldState(1);
  st.techs = TECHS.map((t) => t.id);
  st.introDone = true;
  const s = new Session(st);
  const t0 = performance.now();
  s.runCode(code);
  for (let i = 0; i < 100_000 && s.runState === 'RUNNING'; i++) s.advance(5000);
  const ms = performance.now() - t0;
  if (s.runState === 'ERROR') throw new Error(JSON.stringify(s.diagnostics[0]));
  return { ticks: s.world.state.tick, instr: s.stepCount, ms };
}

describe.runIf(!!process.env['BENCH07'])('benchmarks 07', () => {
  it('gera docs/benchmarks/bench-07.json e tabela', () => {
    const out: Record<string, unknown> = {};
    const lines: string[] = [];
    const row = (name: string, r: ReturnType<typeof measure>) => {
      out[name] = r;
      lines.push(
        `| ${name} | ${fmt({ med: r.tps.med / 1e6, min: r.tps.min / 1e6, max: r.tps.max / 1e6 }, 2)} | ${fmt({ med: r.ips.med / 1e6, min: r.ips.min / 1e6, max: r.ips.max / 1e6 }, 2)} | ${fmt(r.ms, 1)} | ${r.ticks} |`,
      );
    };
    // exploração (execuções completas, nível 8, sem peças; labirinto com peças básicas)
    const dun =
      (id: string, biome: string, extra = {}) =>
      () => {
        const r = runDungeon(strategy07(id, biome), { seed: 1, biome, ...extra });
        return { ticks: r.ticks, instr: r.instructions, ms: r.ms || 0.5 };
      };
    row('cripta_H', measure(dun('H', 'Crypt')));
    row('cavernas_H', measure(dun('H', 'Crystal')));
    row('cavernas_E_bfs', measure(dun('E', 'Crystal')));
    row('cavernas_F_dijkstra', measure(dun('F', 'Crystal')));
    row('cavernas_G_astar', measure(dun('G', 'Crystal')));
    row(
      'labirinto_N_minotauro',
      measure(dun('N', 'Maze', { level: 10, gear: BASIC, bag: { minor_health: 3 } })),
    );
    row(
      'labirinto_evasao',
      measure(() => {
        const r = runDungeon(evadeMaze('distance'), { seed: 81, biome: 'Maze', level: 8, gear: BASIC });
        if (r.error) throw new Error(r.error);
        return { ticks: r.ticks, instr: r.instructions, ms: Math.max(0.5, r.ms) };
      }),
    );
    // combate
    const enc = (id: string, c: string, level: number) => () => {
      const t0 = performance.now();
      const r = runEncounter(id, stratH(c), {
        level,
        seed: 1,
        gear: KIT,
        bag: { greater_health: 3, antidote: 2, greater_mana: 2 },
        maxTicks: 30000,
      });
      return { ticks: r.ticks, instr: r.instructions, ms: performance.now() - t0 };
    };
    row('encontro_um_inimigo', measure(enc('skirmish', 'Skirmish', 8)));
    row('encontro_varios_inimigos', measure(enc('wolf_pack', 'WolfPack', 8)));
    row('rei_dos_slimes', measure(enc('slime_king', 'SlimeKing', 10)));
    row('imperador_esqueleto', measure(enc('skeleton_emperor', 'SkeletonEmperor', 10)));
    row('hidra_ancestral', measure(enc('ancient_hydra', 'AncientHydra', 10)));
    // interpretador
    for (const a of ['dfs_iter', 'dfs_rec', 'bfs', 'dijkstra', 'astar', 'colecoes'])
      row(
        `algoritmo_${a}`,
        measure(() => runScript(ALG(a))),
      );
    // motor: geração e validação por segundo
    const eng: string[] = [];
    for (const [k, size] of [
      ['crypt', 0],
      ['crystal', 0],
      ['maze', 7],
      ['maze', 15],
    ] as [DunKind, number][]) {
      const one = () => {
        const t0 = performance.now();
        for (let i = 0; i < 100; i++) generateValid('b', k, 1000 + i, size);
        return performance.now() - t0;
      };
      one();
      const g = stat(Array.from({ length: REP }, one).map((ms) => 100 / (ms / 1000)));
      const site = generateValid('b', k, 1000, size).site!;
      const vone = () => {
        const t0 = performance.now();
        for (let i = 0; i < 200; i++) validate(site);
        return performance.now() - t0;
      };
      vone();
      const v = stat(Array.from({ length: REP }, vone).map((ms) => 200 / (ms / 1000)));
      out[`gen_${k}${size || ''}`] = { genPerSec: g, validatePerSec: v };
      eng.push(`| ${k}${size ? ` ${size}` : ''} | ${fmt(g)} | ${fmt(v)} |`);
    }
    // visibilidade: look() em masmorra ativa
    const w = new Session(createWorldState(1)).world;
    w.state.techs = TECHS.map((t) => t.id);
    w.dunSys.enter('crystal');
    const lone = () => {
      const t0 = performance.now();
      for (let i = 0; i < 20000; i++) w.dunSys.look();
      return performance.now() - t0;
    };
    lone();
    const look = stat(Array.from({ length: REP }, lone).map((ms) => 20000 / (ms / 1000)));
    out['look_per_sec'] = look;
    const heap = process.memoryUsage().heapUsed;
    writeFileSync(
      process.env['BENCH07_OUT'] ?? 'docs/benchmarks/bench-07.json',
      JSON.stringify({ node: process.version, heapUsedMB: Math.round(heap / 1e6), results: out }, null, 2),
    );
    console.log(
      [
        '| Cenário | Ticks/s (milhões) | Instruções/s (milhões) | ms por execução | Ticks |',
        '|---|---|---|---|---|',
        ...lines,
        '',
        '| Masmorra | Gerações válidas/s | Validações/s |',
        '|---|---|---|',
        ...eng,
        '',
        `look()/s: ${fmt(look)}`,
        `heap: ${Math.round(heap / 1e6)} MB`,
      ].join('\n'),
    );
  }, 3_600_000);
});
