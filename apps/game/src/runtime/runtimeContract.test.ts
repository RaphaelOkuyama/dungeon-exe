import { writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { TECHS, World, emptyStats } from '@dungeon/engine';
import { copyBoundaryValue, runtimeFor } from '@dungeon/scripting';
import { GENESIS_BOOTSTRAP, parseGenesis } from '../endgame/genesis';
import { SANDBOX_PRESET, parseSandbox } from '../endgame/sandbox';
import { LabRun, replayRun, validReplay } from '../lab/labRun';
import { newCampaign } from '../persistence/db';
import { restoreRevision, type Revision } from '../persistence/library';
import { parseSave } from '../persistence/schema';
import { evaluateContract } from '../education/judge';
import { CONTRACTS } from '../education/catalog';
import { createHost, GAMEPLAY_OPERATIONS } from './hostApi';
import { GuildSession } from './guildSession';
import { knowledgeMap, validationContext } from './knowledge';
import { Session } from './session';

it.each(['python'] as const)(
  '%s prepara, mede e observa o programa real, e recusa artefato forjado',
  (language) => {
    const runtime = runtimeFor(language);
    const world = World.create(7);
    const host = createHost(world, emptyStats(), () => undefined);
    const context = validationContext(language, ['attack'], [], false);
    const prepared = runtime.prepare({ code: 'attack()', language }, context);
    expect(prepared.ok).toBe(true);
    if (!prepared.ok) throw new Error('preparação recusada');
    expect(prepared.program.requirements.functions).toEqual(['attack']);
    expect(prepared.program).toMatchObject({ language, sourceLines: 1 });
    expect(runtime.prepare({ code: 'while True:\n    attack()', language }, context)).toMatchObject({
      ok: false,
      diagnostics: [{ kind: 'locked' }],
    });
    expect(() => runtime.createExecution({ ...prepared.program }, host)).toThrow(/incompatível/);
    const meter = { instructions: 0, computeTicks: 0, gameplayTicks: 0, apiCalls: 0 };
    const execution = runtime.createExecution(prepared.program, host, meter);
    execution.setProbe({ before: () => true });
    expect(execution.next()).toMatchObject({ done: false, value: { pause: true, ticks: 0 } });
    expect(world.state.introDone).toBe(false);
    execution.setProbe(null);
    expect(execution.next().done).toBe(false);
    expect(world.state.introDone).toBe(true);
    expect(meter.gameplayTicks).toBeGreaterThan(0);
    expect(runtime.observe(execution, host).evaluate(runtime.parseWatch('1 + 2')).text).toBe('3');
    execution.cancel();
    expect(execution.next().done).toBe(true);
  },
);

it('confere despacho semântico, autorização e retorno sem referência ao mundo', () => {
  const a = World.create(7);
  const b = World.create(7);
  const original = createHost(a, emptyStats(), () => undefined);
  const semantic = createHost(b, emptyStats(), () => undefined);
  expect(semantic.invoke('combat.attack', [])).toEqual(original.call('attack', []));
  expect(a.state).toEqual(b.state);
  expect(() => semantic.invoke('resources.collect', [])).toThrow(/adquirida/);
  expect(() => semantic.invoke('combat.attack', [NaN])).toThrow(/fronteira/);
  expect(() => semantic.invoke('combat.attack', [-1])).toThrow();
  expect(() => semantic.invoke('constructor', [])).toThrow(/desconhecida/);
  b.state.techs.push('pos_sense', 'movement');
  const result = semantic.invoke('position.read', []);
  expect(result.value).toEqual({ kind: 'tuple', items: [0, 0] });
  if (result.value && typeof result.value === 'object' && result.value.kind === 'tuple')
    result.value.items[0] = 99;
  expect(semantic.invoke('position.read', []).value).toEqual({ kind: 'tuple', items: [0, 0] });
  expect(() =>
    semantic.invoke('movement.move', [{ kind: 'enum', namespace: 'Direction', name: 'Westward' }]),
  ).toThrow(/desconhecida/);
});

it('valida dados excessivos, ciclos, valores não finitos e descritores adulterados', () => {
  const cyclic = { kind: 'list', items: [] as unknown[] };
  cyclic.items.push(cyclic);
  const getter = {
    kind: 'float',
    get value() {
      throw new Error('getter executado');
    },
  };
  for (const value of [
    cyclic,
    getter,
    Object.create({ kind: 'list', items: [] }),
    { kind: 'float', value: Infinity },
    2 ** 53,
    'a'.repeat(2001),
    { kind: 'list', items: Array(1001).fill(0) },
  ])
    expect(() => copyBoundaryValue(value)).toThrow('fronteira');
  expect(copyBoundaryValue({ kind: 'coordinate', x: -1, y: 0 })).toEqual({ kind: 'coordinate', x: -1, y: 0 });
});

it('mantém a ordem e os resultados da guilda em lotes diferentes, inclusive ao cancelar espera', () => {
  const run = (batch: number) => {
    const world = World.create(7).state;
    world.techs = TECHS.map((tech) => tech.id);
    world.coins = 50;
    world.jelly = 10;
    const guild = new GuildSession(world);
    expect(guild.recruit('Aliado')).toBe(true);
    guild.run(1, 'message = wait_message(1000)\nattack()');
    for (let i = 0; !guild.primary.waitingFor && i < 5; i++) guild.advance(1);
    expect(guild.primary.waitingFor).toBe('message');
    guild.stop(1);
    guild.run(1, 'attack()\ncollect()\nwait(40)\nattack()\ncollect()');
    while (guild.active) guild.advance(batch);
    return { world: guild.world.state, stats: guild.primary.stats, pulses: guild.pulses };
  };
  expect(run(1)).toEqual(run(33));
});

it('rejeita linguagem incompatível antes de executar, restaurar, submeter ou reproduzir', async () => {
  const save = newCampaign('Campanha', undefined, 7);
  expect(parseSave({ ...save, language: undefined })).toMatchObject({
    ok: true,
    save: { language: 'python' },
  });
  expect(parseSave({ ...save, language: 'desconhecida' }).ok).toBe(false);
  expect(() => runtimeFor('desconhecida')).toThrow(/indisponível/);
  const session = new Session(save.world);
  expect(() => session.runCode('attack()', 'javascript')).toThrow(/incompatível/);
  const guild = new GuildSession(save.world);
  expect(() => guild.setCode(2, 'attack()', 'javascript')).toThrow(/incompatível/);
  expect(guild.world.state.tick).toBe(0);
  expect(() => parseGenesis(JSON.stringify({ ...GENESIS_BOOTSTRAP, language: 'desconhecida' }))).toThrow(
    /language/,
  );
  expect(() =>
    parseGenesis(
      JSON.stringify({
        ...GENESIS_BOOTSTRAP,
        scripts: [{ ...GENESIS_BOOTSTRAP.scripts[0], language: 'javascript' }],
      }),
    ),
  ).toThrow(/language/);
  expect(() => parseSandbox(JSON.stringify({ ...SANDBOX_PRESET, language: 'desconhecida' }))).toThrow(
    /language/,
  );
  expect(() => restoreRevision({ language: 'javascript' } as Revision, 'python')).toThrow(/incompatível/);
  await expect(
    evaluateContract(CONTRACTS[0]!, ['attack()'], { language: 'desconhecida' as never }),
  ).rejects.toThrow(/indisponível/);

  const lab = new LabRun(save.world);
  expect(() => lab.command({ kind: 'run', agent: 1, code: 'attack()', language: 'javascript' })).toThrow(
    /incompatível/,
  );
  expect(lab.commands).toHaveLength(0);
  lab.command({ kind: 'run', agent: 1, code: 'attack()' });
  lab.runTo(1000);
  lab.checkpoint();
  const record = lab.replay();
  expect(record).toMatchObject({
    language: 'python',
    runtimeVersion: 'python-1',
    costModel: 'python-ticks-1',
  });
  expect(validReplay({ ...record, language: 'javascript' })).toBe(false);
  expect(validReplay({ ...record, end: { tick: Infinity, pulses: 100 } })).toBe(false);
  expect(replayRun({ ...record, costModel: 'outro' }).check).toMatchObject({
    ok: false,
    reason: 'incompatível',
  });
  expect(
    replayRun({ ...record, language: undefined, runtimeVersion: undefined, costModel: undefined }).check.ok,
  ).toBe(true);
});

it('deriva o inventário e o mapa dos registros de despacho e conhecimento', () => {
  const operations = GAMEPLAY_OPERATIONS;
  expect(new Set(operations.map((op) => op.id)).size).toBe(operations.length);
  expect(operations.every((op) => op.doc && op.knowledge.length)).toBe(true);
  const knowledge = knowledgeMap('python');
  expect(
    knowledge
      .flatMap((tech) => tech.constructs)
      .every((construct) => construct.implemented && construct.competency),
  ).toBe(true);
  if (process.env['WRITE_API_INVENTORY'])
    writeFileSync('docs/benchmarks/api-14.0.json', JSON.stringify({ operations, knowledge }, null, 2) + '\n');
});
