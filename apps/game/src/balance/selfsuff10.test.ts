import { writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { CONFIG } from '@dungeon/engine';
import { FARM, orderLoop, plan, prepare } from './industry09';
import { GuildSession } from '../runtime/guildSession';
import { IndustryMonitor } from '../runtime/diagnostics';

/**
 * Desafio de autossuficiência industrial (impl. 10, §40). Mesmo cenário e mesmas regras da 09;
 * nada na economia foi alterado. Sustentável = estoques de insumos não caem no último terço,
 * saldo de moedas não cai e há entregas no último terço (não vale viver do estoque inicial).
 */
type Policy =
  | 'sem coordenação'
  | 'demanda e reservas'
  | 'controle de energia'
  | 'compra intensiva'
  | 'despesas limitadas'
  | 'autossuficiente'
  | 'demanda coordenada';
const POLICIES: Policy[] = [
  'sem coordenação',
  'demanda e reservas',
  'controle de energia',
  'compra intensiva',
  'despesas limitadas',
  'autossuficiente',
];
const INPUTS = ['jelly', 'bones', 'crystals'] as const;

function scripts(s: GuildSession, policy: Policy, n: number): string {
  const sites = s.world.base.state!.facilities;
  const refinery = sites.find((f) => f.type === 'Refinery')!.id;
  switch (policy) {
    case 'sem coordenação':
      return plan(s, n, 'B');
    case 'demanda e reservas':
      return plan(s, n, 'F');
    case 'controle de energia':
      return plan(s, n, 'G');
    case 'compra intensiva':
      return plan(s, n, 'H');
    case 'despesas limitadas':
      // H, mas o comprador faz no máximo 6 compras na janela
      return n === 4
        ? `compras = 0
while True:
    bones = get_market_stock(Resource.Bones)
    if compras < 6 and bones != None and bones >= 12:
        market_buy(Resource.Bones, 12, 90)
        compras += 1
    if get_available_resource(Resource.Gelatin) >= 250:
        market_sell(Resource.Gelatin, 12, 6)
    wait(650)`
        : plan(s, n, 'H');
    case 'demanda coordenada': {
      // impl. 11: produz só o que o consumidor pede, consome a saída, guarda energia e compra só o reposto
      const tower = sites.find((f) => f.type === 'ArcaneTower')!.id;
      const refinery2 = sites.filter((f) => f.type === 'Refinery')[1]?.id ?? refinery;
      if (n === 1)
        return `while True:
    if get_material_stock(Material.gel) < 4 and get_available_resource(Resource.Gelatin) >= 60:
        job = enqueue_production(${refinery}, IndustrialRecipe.ConcentratedGel, 2)
        if job != None:
            while not collect_production(job):
                wait(60)
    wait(120)`;
      if (n === 2)
        return `while True:
    ok = get_material_stock(Material.gel) >= 1 and get_material_stock(Material.alloy) < 30
    if ok and get_energy_supply() >= 3 and get_available_resource(Resource.Bones) >= 3 and get_available_resource(Resource.Crystals) >= 1:
        job = enqueue_production(${refinery2}, IndustrialRecipe.BoneAlloy, 1)
        if job != None:
            while not collect_production(job):
                wait(60)
    wait(150)`;
      if (n === 3)
        return `while True:
    if get_energy_supply() < 6:
        job = enqueue_production(${tower}, IndustrialRecipe.ArcaneCharge, 1)
        if job != None:
            while not collect_production(job):
                wait(80)
    wait(300)`;
      if (n === 4)
        return `while True:
    b = get_market_stock(Resource.Bones)
    c = get_market_stock(Resource.Crystals)
    if b != None and b >= 60:
        market_buy(Resource.Bones, 6, 12)
    if c != None and c >= 36:
        market_buy(Resource.Crystals, 2, 20)
    wait(600)`;
      return FARM;
    }
    case 'autossuficiente':
      // refino só do que os fazendeiros repõem; nada comprado
      return n === 1
        ? `while True:
    if get_available_resource(Resource.Gelatin) >= 400:
        job = enqueue_production(${refinery}, IndustrialRecipe.ConcentratedGel, 1)
        if job != None:
            while not collect_production(job):
                wait(100)
    wait(400)`
        : n === 2
          ? orderLoop(refinery, 'ConcentratedGel', 1, 4000).replace('wait(30)', 'wait(2000)')
          : FARM;
  }
}

function measure(policy: Policy, seed: number, ticks: number) {
  const s = prepare(8, 15, seed);
  const w = s.world.state;
  const cores0 = w.cores;
  const mon = new IndustryMonitor();
  mon.start(w);
  for (let n = 1; n <= 8; n++) s.run(n, scripts(s, policy, n));
  const third = Math.floor((2 * ticks) / 3);
  const t0 = w.tick;
  let delivered = 0;
  let lastThird = 0;
  let mark: Record<string, number> | null = null;
  const t1 = performance.now();
  for (let k = 0; k < ticks; k += 500) {
    s.advance(Math.min(500, ticks - k));
    mon.observe(w);
    const snap = s.snapshot();
    const got = snap.events.filter((e) => e.type === 'BASE_CHANGED' && e.kind === 'collected').length;
    delivered += got;
    if (w.tick - t0 > third) {
      lastThird += got;
      mark ??= { coins: w.coins, ...Object.fromEntries(INPUTS.map((r) => [r, w[r]])) };
    }
  }
  const rep = mon.report(w);
  const end = { coins: w.coins, ...Object.fromEntries(INPUTS.map((r) => [r, w[r]])) } as Record<
    string,
    number
  >;
  const drift = Object.fromEntries(Object.keys(end).map((k) => [k, end[k]! - (mark?.[k] ?? end[k]!)]));
  const blocked = rep.sites.reduce((n, x) => n + x.waitingResources + x.waitingEnergy + x.waitingOutput, 0);
  const sustainable = lastThird > 0 && INPUTS.every((r) => drift[r]! >= 0) && (drift['coins'] ?? 0) >= 0;
  return {
    policy,
    seed,
    ticks,
    delivered,
    lastThird,
    coins: w.coins - rep.coins.start,
    bought: rep.coins.bought,
    sold: rep.coins.sold,
    purchases: rep.coins.boughtUnits,
    energyUsed: rep.energyUsed,
    blockedSiteTicks: blocked,
    driftLastThird: drift,
    sustainable,
    findings: rep.findings.slice(0, 6),
    energyEnd: w.energy,
    coresUsed: cores0 - w.cores,
    jobsAtEnd: (w.base?.jobs ?? []).reduce<Record<string, number>>(
      (m, j) => ((m[j.state] = (m[j.state] ?? 0) + 1), m),
      {},
    ),
    realMs: Math.round(performance.now() - t1),
  };
}

it('mede as políticas industriais no laboratório (janela curta)', () => {
  const a = measure('sem coordenação', 29, 20_000);
  expect(a.delivered).toBe(0); // sem coletar, nada é entregue (achado da 09)
  expect(a.findings.join(' ')).toMatch(/backpressure|esperando|ociosa/);
  const h = measure('compra intensiva', 29, 20_000);
  expect(h.bought).toBeGreaterThan(0);
}, 120_000);

it.runIf(!!process.env['BENCH11'])(
  'autossuficiência 11: demanda coordenada vs autossuficiente da 10, 2 sementes × 30 min',
  () => {
    const ticks = 30 * 60 * CONFIG.ticksPerSecond;
    const rows = (['autossuficiente', 'demanda coordenada'] as Policy[]).flatMap((p) =>
      [29, 71].map((seed) => measure(p, seed, ticks)),
    );
    writeFileSync('docs/benchmarks/selfsuff-11.json', JSON.stringify(rows, null, 2));
    const md = [
      '| Política | Semente | Entregues | Último terço | Δ moedas | Compras | Vendas | Δ gelatina 1/3 | Δ ossos 1/3 | Δ cristais 1/3 | Energia usada | Energia final | Núcleos gastos | Lotes no fim | Sustentável |',
      '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|:-:|',
      ...rows.map(
        (r) =>
          `| ${r.policy} | ${r.seed} | ${r.delivered} | ${r.lastThird} | ${r.coins} | ${r.bought} | ${r.sold} | ${r.driftLastThird['jelly']} | ${r.driftLastThird['bones']} | ${r.driftLastThird['crystals']} | ${r.energyUsed} | ${r.energyEnd} | ${r.coresUsed} | ${Object.entries(
            r.jobsAtEnd,
          )
            .filter(([k]) => k !== 'COMPLETED')
            .map(([k, v]) => `${k} ${v}`)
            .join(', ')} | ${r.sustainable ? 'sim' : 'não'} |`,
      ),
    ].join('\n');
    writeFileSync('docs/benchmarks/selfsuff-11.md', md + '\n');
  },
  900_000,
);

it.runIf(!!process.env['BENCH10'])(
  'desafio de autossuficiência: 6 políticas × 2 sementes × 30 min',
  () => {
    const ticks = 30 * 60 * CONFIG.ticksPerSecond;
    const rows = POLICIES.flatMap((p) => [29, 71].map((seed) => measure(p, seed, ticks)));
    writeFileSync('docs/benchmarks/selfsuff-10.json', JSON.stringify(rows, null, 2));
    const md = [
      '| Política | Semente | Entregues | Último terço | Δ moedas | Compras (moedas) | Vendas | Bloqueio (instalação·tick) | Δ gelatina 1/3 | Δ ossos 1/3 | Δ cristais 1/3 | Energia final | Lotes no fim | Sustentável |',
      '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|:-:|',
      ...rows.map(
        (r) =>
          `| ${r.policy} | ${r.seed} | ${r.delivered} | ${r.lastThird} | ${r.coins} | ${r.bought} | ${r.sold} | ${r.blockedSiteTicks} | ${r.driftLastThird['jelly']} | ${r.driftLastThird['bones']} | ${r.driftLastThird['crystals']} | ${r.energyEnd} | ${Object.entries(
            r.jobsAtEnd,
          )
            .filter(([k]) => k !== 'COMPLETED')
            .map(([k, v]) => `${k} ${v}`)
            .join(', ')} | ${r.sustainable ? 'sim' : 'não'} |`,
      ),
    ].join('\n');
    writeFileSync('docs/benchmarks/selfsuff-10.md', md + '\n');
  },
  600_000,
);
