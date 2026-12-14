import { describe, expect, it } from 'vitest';
import { TECHS, createWorldState, newGuildServices } from '@dungeon/engine';
import { GuildSession } from './guildSession';
import { Session } from './session';
import { DEFAULT_SETTINGS, GUILD_SAVE_VERSION, parseSave } from '../persistence/schema';
import { BOSS_CHAIN, KIT } from '../balance/enc06';
import { LIB, stratH } from '../balance/strategies06';
import { tacticalBoss } from '../balance/bossFinal';

function group(seed = 7) {
  const state = createWorldState(seed);
  state.techs = TECHS.map((t) => t.id);
  state.guild = {
    name: 'Companhia',
    primaryName: 'A',
    primaryRole: '',
    primaryBusyUntil: 0,
    members: [],
    services: newGuildServices(),
  };
  const s = new GuildSession(state);
  s.world.addAdventurer(2, 'B');
  s.register(2);
  return s;
}

describe('tempo da campanha', () => {
  it('mantém o caminho individual e o contrato de ações anterior', () => {
    const state = createWorldState(31);
    state.techs = TECHS.map((t) => t.id);
    const previous = new Session(state);
    const guild = new GuildSession(state);
    const code =
      'enter_training(Enemy.Slime)\ncast(Skill.PowerStrike)\nwait(500)\nleave_training()\nprint(move(East), attack(), collect())';
    previous.runCode(code);
    guild.run(1, code);
    for (const n of [1, 27, 700, 600]) {
      previous.advance(n);
      guild.advance(n);
      expect(guild.primary.snapshot()).toEqual(previous.snapshot());
    }
  });

  it('sobrepõe ações de dois aventureiros e preserva escopos isolados', () => {
    const s = group();
    const code = 'n = 3\nwait(100)\nprint(n, get_tick())';
    const single = new Session(s.world.state);
    single.runCode(code);
    s.run(1, code);
    s.run(2, code.replace('= 3', '= 40'));
    s.advance(500);
    single.advance(500);
    expect(s.world.state.tick).toBe(single.world.state.tick);
    const logs = [s.primary, s.execution(2)!].map((session) =>
      session
        .snapshot()
        .logs.filter((line) => line.kind === 'print')
        .map((line) => line.text),
    );
    expect(logs[0]?.[0]?.split(' ')[0]).toBe('3');
    expect(logs[1]?.[0]?.split(' ')[0]).toBe('40');
    expect(logs[0]?.[0]?.split(' ')[1]).toBe(logs[1]?.[0]?.split(' ')[1]);
  });

  it('processa o mundo uma vez e não duplica coleta sob disputa', () => {
    const s = group();
    const w = s.world.state;
    w.cells[0]!.loot.jelly = 5;
    w.introDone = true;
    s.run(1, 'collect()');
    s.run(2, 'collect()');
    s.advance(300);
    expect(w.jelly).toBe(5);
    expect(w.cells[0]!.loot.jelly).toBe(0);
    expect(s.primary.stats.validCollects + s.execution(2)!.stats.validCollects).toBe(1);
  });

  it('preserva o resultado sob tamanhos de lote distintos e isola erros', () => {
    const run = (batch: number) => {
      const s = group();
      s.run(1, 'função_inexistente()');
      s.run(2, 'while True:\n    attack()\n    collect()');
      for (let i = 0; i < 2000; i += batch) s.advance(batch);
      expect(s.primary.runState).toBe('ERROR');
      expect(s.execution(2)?.runState).toBe('RUNNING');
      expect(s.world.state.jelly).toBeGreaterThan(0);
      return structuredClone(s.world.state);
    };
    expect(run(1)).toEqual(run(20));
  });

  it('pausa individualmente e mantém o relógio congelado na pausa global', () => {
    const s = group();
    s.run(1, 'while True:\n    x = 1');
    s.run(2, 'while True:\n    x = 2');
    s.advance(20);
    const before = s.primary.stepCount;
    s.pause(1);
    s.advance(20);
    expect(s.primary.stepCount).toBe(before);
    expect(s.execution(2)!.stepCount).toBeGreaterThan(before);
    s.paused = true;
    s.advance(40);
    expect(s.world.state.tick).toBe(40);
  });
});

describe('contextos e restauração', () => {
  it('reserva apenas trabalho no setor e libera a célula ao parar', () => {
    const s = group();
    s.world.state.introDone = true;
    s.world.state.cells[0]!.loot.coins = 7;
    s.run(1, 'reserve_tile(0, 0, 300)\nwait(200)');
    s.run(2, 'wait(12)\ncollect()');
    s.advance(80);
    const before = s.world.state.coins;
    expect(s.world.state.cells[0]!.loot.coins).toBe(7);
    s.stop(1);
    s.run(2, 'collect()');
    s.advance(100);
    expect(s.world.state.coins).toBe(before + 7);
  });

  it('partilha os mapas, mas impede entradas concorrentes no mesmo sítio', () => {
    const s = group();
    s.world.state.level = 10;
    s.world.state.guild!.members[0]!.level = 10;
    s.run(1, 'print(enter_dungeon(Dungeon.Crypt))\nwait(500)');
    s.run(
      2,
      'wait(25)\nprint(enter_dungeon(Dungeon.Crypt))\nprint(enter_dungeon(Dungeon.Crystal))\nwait(500)',
    );
    s.advance(240);
    expect(s.world.state.dun.active).toBe('crypt');
    expect(s.world.state.guild!.members[0]!.dun.active).toBe('crystal');
    expect(Object.keys(s.world.state.dun.sites).sort()).toEqual(['crypt', 'crystal']);
    expect(s.world.state.guild!.members[0]!.dun.sites).toEqual({});
    const saved = parseSave({
      id: 'two',
      name: 'Guilda',
      language: 'python',
      code: '',
      settings: DEFAULT_SETTINGS,
      updatedAt: 0,
      saveVersion: GUILD_SAVE_VERSION,
      world: structuredClone(s.world.state),
    });
    if (!saved.ok) throw new Error(saved.error);
    const resumed = new GuildSession(saved.save.world);
    expect(resumed.world.state).toEqual(s.world.state);
    expect(resumed.primary.runState).toBe('IDLE');
    expect(resumed.execution(2)?.runState).toBe('IDLE');
  });

  it('divide um encontro com o líder e entrega uma primeira recompensa', () => {
    const s = group();
    s.run(1, 'enter_encounter(Encounter.Skirmish)\nwait(900)');
    s.run(2, 'wait(24)\nprint(join_ally_encounter(1))\nwait(600)');
    s.advance(150);
    const w = s.world;
    const guest = w.state.guild!.members[0]!;
    expect(guest.team).toBeDefined();
    expect(w.encounterParty()).toEqual([1, 2]);
    expect(w.asAdventurer(2, () => w.encounterAlly(1)?.hp)).toBe(w.state.hero.hp);
    w.state.hero.hp = 10;
    const mana = guest.hero.mana;
    expect(w.asAdventurer(2, () => w.healAlly(1)).ok).toBe(true);
    expect(w.state.hero.hp).toBeGreaterThan(10);
    expect(guest.hero.mana).toBeLessThan(mana);
    expect(w.asAdventurer(2, () => w.healAlly(1)).ok).toBe(false);
    const enc = w.state.enc!;
    const [last] = enc.foes.splice(0, enc.foes.length);
    last!.hp = 1;
    last!.x = guest.team!.x + 1;
    last!.y = guest.team!.y;
    enc.foes.push(last!);
    expect(w.asAdventurer(2, () => w.attack(last!.id)).ok).toBe(true);
    expect(w.state.enc).toBeNull();
    expect(guest.team).toBeUndefined();
    expect(w.state.encMeta.done.skirmish?.wins).toBe(1);
    expect(w.state.encMeta.done.skirmish?.last?.rewards.coins).toBe(25);
    expect(w.state.objectives).toContain('guild_victory');
  });

  it('preserva entrega e libera reservas e claims órfãos na leitura do save', () => {
    const s = group();
    s.world.state.jelly = 20;
    s.run(
      1,
      'reserve_resource(Resource.Gelatin, 10)\nsend_message(2, "pedido")\nenqueue_task("oficina", 3)\nclaim_task("oficina")\nwait(200)',
    );
    s.advance(80);
    const restored = new GuildSession(structuredClone(s.world.state));
    expect(restored.world.state.tick).toBe(s.world.state.tick);
    expect(restored.active).toBe(false);
    restored.advance(1000);
    expect(restored.world.state.tick).toBe(s.world.state.tick);
    expect(restored.world.guildServices.state!.reservations[0]?.state).toBe('RELEASED');
    expect(restored.world.guildServices.state!.tasks[0]?.status).toBe('RETRYABLE');
    expect(restored.world.guildServices.hasMessage(2)).toBe(true);
  });

  const bosses = [
    ['slime_king', 'SlimeKing'],
    ['skeleton_emperor', 'SkeletonEmperor'],
    ['ancient_hydra', 'AncientHydra'],
  ] as const;
  const teams = [
    [7, 2, 'magic'],
    [41, 4, 'defensive'],
    [42, 4, 'hybrid'],
  ] as const;
  it.each(
    bosses.flatMap(([id, encounter]) =>
      teams.map(([seed, count, style]) => [id, encounter, seed, count, style] as const),
    ),
  )('vence %s (%s) na seed %d com %d atores, estilo %s', (id, encounter, seed, count, style) => {
    const s = group(seed);
    const w = s.world;
    for (let actor = 3; actor <= count; actor++) {
      w.addAdventurer(actor, `Aliado ${actor}`);
      s.register(actor);
    }
    w.state.introDone = true;
    for (const defeated of BOSS_CHAIN.filter((boss) => boss !== id)) {
      w.state.encMeta.done[defeated] = {
        state: 'REWARD_CLAIMED',
        wins: 1,
        defeats: 0,
        claimed: true,
        best: null,
        last: null,
      };
    }
    for (let actor = 1; actor <= count; actor++)
      w.asAdventurer(actor, () => {
        w.state.level = 16;
        for (const piece of KIT) {
          const [def, level] = piece.split(':');
          const uid = w.grantItem(def!);
          w.item(uid)!.level = Number(level);
          expect(w.equip(uid).ok).toBe(true);
        }
        w.state.hero.hp = w.stat('maxHealth');
        w.state.hero.mana = w.stat('maxMana');
        w.state.bag = { greater_health: 3, greater_mana: 3, antidote: 3 };
      });
    const support = (actor: number) => `${LIB}
for i in range(20):
    if join_ally_encounter(1):
        break
    wait(50)
while len(get_allies()) > 0:
    if threatened() and escape():
        continue
    ally_hp = get_ally_health(1)
    if ${actor === 2 ? 'ally_hp != None and ally_hp < 80 and heal_ally(1)' : 'get_health() < 90 and cast(Skill.Guard)'}:
        continue
    if get_health() < 55 and cast(Skill.Heal):
        continue
    foe = nearest()
    if foe > 0:
        if ${style === 'defensive' ? 'True' : 'not cast(Skill.FireBurst, foe)'}:
            distance = get_enemy_distance(foe)
            if distance != None and distance <= 1:
                attack(foe)
            else:
                step_toward(foe)
    else:
        wait(20)`;
    s.run(1, style === 'magic' ? stratH(encounter) : tacticalBoss(encounter, style));
    for (let actor = 2; actor <= count; actor++) s.run(actor, support(actor));
    s.advance(55_000);
    const actors = Array.from({ length: count }, (_, i) => s.execution(i + 1)!);
    expect(actors.flatMap((actor) => actor.diagnostics)).toEqual([]);
    expect(w.state.encMeta.done[id]).toMatchObject({ wins: 1, claimed: true, last: { result: 'VICTORY' } });
    expect(actors.slice(1).some((actor) => actor.stats.encDamage > 0)).toBe(true);
    const events = s.snapshot().events;
    expect(events.filter((event) => event.type === 'GUILD_JOINED_ENCOUNTER')).toHaveLength(count - 1);
    expect(events.filter((event) => event.type === 'ENC_ENDED' && event.result === 'VICTORY')).toHaveLength(
      1,
    );
    expect(w.state.objectives).toContain('guild_victory');
    if (process.env['COOP09']) {
      const byActor = (type: 'FOE_HIT' | 'HERO_HIT', damageType?: string) =>
        actors.map((_, i) =>
          events.reduce(
            (sum, event) =>
              sum +
              (event.type === type &&
              event.adventurerId === i + 1 &&
              (!damageType || event.damageType === damageType)
                ? event.damage
                : 0),
            0,
          ),
        );
      console.log(
        'COOP_09',
        JSON.stringify({
          id,
          seed,
          count,
          style,
          time: w.state.encMeta.done[id]!.last!.ticks,
          physical: byActor('FOE_HIT', 'physical'),
          dealt: byActor('FOE_HIT'),
          taken: byActor('HERO_HIT'),
          heals: actors.map((actor) => actor.stats.casts.heal ?? 0),
          guards: actors.map((actor) => actor.stats.casts.guard ?? 0),
          reward: w.state.encMeta.done[id]!.last!.rewards,
        }),
      );
    }
  });
});

describe('ferramentas cooperativas da guilda', () => {
  it('dá progresso aos 32 aventureiros sob contenção prolongada do mesmo lock', () => {
    const s = group();
    for (let id = 3; id <= 32; id++) {
      s.world.addAdventurer(id, `Aventureiro ${id}`);
      s.register(id);
    }
    for (let id = 1; id <= 32; id++) {
      s.run(
        id,
        `while True:
    if acquire_lock("forno", 800):
        atomic_add("trabalhador ${id}", 1)
        wait(3)
        release_lock("forno")`,
      );
    }
    s.advance(15_000);
    expect(s.world.guildServices.state!.memory).toHaveLength(32);
    expect(s.world.guildServices.state!.memory.every((record) => Number(record.value) >= 10)).toBe(true);
  });

  it('isola erro de payload e respeita o limite de entrada de mensagens', () => {
    const s = group();
    s.run(1, 'x = []\nx.append(x)\nsend_message(2, x)');
    s.run(2, 'for i in range(33):\n    print(send_message(1, i))');
    s.advance(1_000);
    expect(s.primary.runState).toBe('ERROR');
    expect(s.execution(2)?.runState).toBe('COMPLETED');
    expect(s.world.guildServices.state!.messages).toHaveLength(32);
  });

  it('preserva ordem FIFO e entrega timeouts sem paralisar quem está fora da fila', () => {
    const s = group();
    s.world.addAdventurer(3, 'C');
    s.register(3);
    s.run(1, 'acquire_semaphore("forno", 90, 1)\nwait(100)\nrelease_semaphore("forno")');
    s.run(
      2,
      'wait(20)\nprint(acquire_semaphore("forno", 200, 1))\natomic_add("lotes", 1)\nrelease_semaphore("forno")',
    );
    s.run(3, 'wait(30)\nprint(acquire_semaphore("forno", 20, 1))\natomic_add("fora", 1)');
    s.advance(300);
    expect(
      s
        .execution(2)!
        .snapshot()
        .logs.some((l) => l.text === 'True'),
    ).toBe(true);
    expect(
      s
        .execution(3)!
        .snapshot()
        .logs.some((l) => l.text === 'False'),
    ).toBe(true);
    expect(s.world.guildServices.read('lotes')).toBe(1);
    expect(s.world.guildServices.read('fora')).toBe(1);
  });
  it('reserva o estoque do proprietário e consome a reserva ao fabricar', () => {
    const s = group();
    Object.assign(s.world.state, { jelly: 100, bones: 100, crystals: 10 });
    s.run(
      1,
      'r = reserve_resource(Resource.Crystals, 10, 1000)\nwait(80)\nprint(craft(Recipe.ArcaneStaff))\nprint(get_reservation_state(r))',
    );
    s.run(2, 'wait(12)\nprint(craft(Recipe.ArcaneStaff))');
    s.advance(500);
    expect(s.world.state.crystals).toBe(0);
    expect(s.world.state.inv.items.some((item) => item.def === 'arcane_staff')).toBe(true);
    expect(s.world.state.guild!.members[0]!.inv.items.some((item) => item.def === 'arcane_staff')).toBe(
      false,
    );
    expect(s.world.guildServices.state!.reservations[0]?.state).toBe('CONSUMED');
  });

  it('acorda um receptor antes do prazo e copia listas enviadas', () => {
    const s = group();
    s.run(1, 'msg = wait_message(400)\nprint(msg)\nprint(get_tick())');
    s.run(2, 'x = [2]\nwait(24)\nsend_message(1, x)\nx.append(99)');
    s.advance(500);
    const prints = s.primary
      .snapshot()
      .logs.filter((l) => l.kind === 'print')
      .map((l) => l.text);
    expect(prints[0]).toBe('(2, [2])');
    expect(Number(prints[1])).toBeLessThan(100);
  });

  it('aplica incrementos atômicos de dois scripts e mantém o prazo de um deadlock', () => {
    const s = group();
    s.run(
      1,
      'atomic_add("lotes", 1)\nacquire_lock("ossos", 300)\nwait(40)\nprint(acquire_lock("cristal", 90))',
    );
    s.run(
      2,
      'atomic_add("lotes", 1)\nacquire_lock("cristal", 300)\nwait(40)\nprint(acquire_lock("ossos", 90))',
    );
    s.advance(500);
    expect(s.world.guildServices.read('lotes')).toBe(2);
    const logs = [s.primary, s.execution(2)!].flatMap((e) => e.snapshot().logs);
    expect(logs.some((l) => l.kind === 'print' && l.text === 'False')).toBe(true);
    expect(
      s.world.guildServices.state!.locks.every((lock) => !lock.owners.length && !lock.waiting.length),
    ).toBe(true);
  });

  it('compara dicionários por conteúdo na atualização condicional', () => {
    const s = group();
    s.run(
      1,
      'shared_set("estado", {"a": 1, "b": 2})\nprint(compare_and_set("estado", {"b": 2, "a": 1}, "feito"))',
    );
    s.advance(100);
    expect(s.world.guildServices.read('estado')).toBe('feito');
  });

  it('reentrega uma tarefa após parar seu trabalhador, com aquisição exclusiva', () => {
    const s = group();
    s.run(1, 'enqueue_task("oficina", "cajado")\nx = claim_task("oficina")\nwait(500)');
    s.run(2, 'wait(20)\nprint(claim_task("oficina"))\nwhile True:\n    wait(10)');
    s.advance(100);
    expect(s.world.guildServices.state!.tasks[0]?.owner?.actor).toBe(1);
    s.stop(1);
    s.stop(2);
    s.run(2, 'x = claim_task("oficina")\ncomplete_task(x[0])');
    s.advance(500);
    expect(s.world.guildServices.state!.tasks[0]).toMatchObject({ status: 'COMPLETED', attempts: 2 });
  });
});
