import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { parseSave } from './schema';
import { deleteCampaign, getSave, listCampaigns, newCampaign, putSave } from './db';

describe('persistência', () => {
  it('cria, salva, carrega preservando código e tecnologias', async () => {
    const c = newCampaign('Heroi', undefined, 5);
    c.code = 'while True:\n    attack()\n';
    c.world.techs = ['attack', 'collect', 'while'];
    c.world.coins = 7;
    await putSave(c);
    const back = await getSave(c.id);
    expect(back.code).toBe(c.code);
    expect(back.world.techs).toEqual(['attack', 'collect', 'while']);
    expect(back.world.coins).toBe(7);
    expect(back.world.seed).toBe(5);
    expect((await listCampaigns()).some((e) => e.id === c.id && e.save)).toBe(true);
  });
  it('rejeita salvar estado inválido', async () => {
    const c = newCampaign('x');
    c.world.coins = -3;
    await expect(putSave(c)).rejects.toThrow(/inválido/);
  });
  it('save corrompido aparece com erro, não carrega, e pode ser apagado', async () => {
    const db = await new Promise<IDBDatabase>((res) => {
      const r = indexedDB.open('dungeon-exe');
      r.onsuccess = () => res(r.result);
    });
    await new Promise<void>((res) => {
      const t = db.transaction('campaigns', 'readwrite');
      t.objectStore('campaigns').put({ id: 'bad', name: 'quebrado', saveVersion: 99 });
      t.oncomplete = () => res();
    });
    db.close();
    const entry = (await listCampaigns()).find((e) => e.id === 'bad');
    expect(entry?.error).toBeTruthy();
    await expect(getSave('bad')).rejects.toThrow(/corrompido/);
    await deleteCampaign('bad');
    expect((await listCampaigns()).some((e) => e.id === 'bad')).toBe(false);
  });
});

describe('migração v1 → v2', () => {
  const v1 = () => ({
    id: 'old-1',
    name: 'Save antigo',
    saveVersion: 1,
    language: 'python',
    updatedAt: 1700000000000,
    code: 'while True:\n    attack()\n    collect()\n',
    settings: { defaultSpeed: 8, autosave: true },
    world: {
      seed: 11,
      rng: 123456,
      tick: 4321,
      level: 3,
      xp: 4,
      coins: 17,
      jelly: 22,
      techs: ['attack', 'collect', 'while'],
      introDone: true,
      slime: { alive: false, hp: 0, respawnAt: 4400, variant: 0.25 },
      loot: { coins: 1, jelly: 1 },
    },
  });
  const put = async (raw: object) => {
    const db = await new Promise<IDBDatabase>((res) => {
      const r = indexedDB.open('dungeon-exe');
      r.onsuccess = () => res(r.result);
    });
    await new Promise<void>((res) => {
      const t = db.transaction('campaigns', 'readwrite');
      t.objectStore('campaigns').put(raw);
      t.oncomplete = () => res();
    });
    db.close();
  };
  it('carrega save v1 preservando tudo e virando grade 1×1', async () => {
    await put(v1());
    const s = await getSave('old-1');
    expect(s.saveVersion).toBe(9);
    expect(s.code).toBe(v1().code);
    expect(s.world).toMatchObject({
      seed: 11,
      rng: 123456,
      tick: 4321,
      level: 3,
      xp: 4,
      coins: 17,
      jelly: 22,
      w: 1,
      h: 1,
      x: 0,
      y: 0,
      objectives: [],
    });
    expect(s.world.techs).toEqual(['attack', 'collect', 'while']);
    expect(s.world.cells).toEqual([
      {
        alive: false,
        hp: 0,
        respawnAt: 4400,
        variant: 0.25,
        loot: {
          coins: 1,
          jelly: 1,
          bones: 0,
          crystals: 0,
          cores: 0,
          energy: 0,
          runes: 0,
          water: 0,
          catalyst: 0,
          essence: 0,
          ancient: 0,
        },
        bless: 0,
        surface: 'stone',
        mode: 'slime',
        mon: null,
      },
    ]);
  });
  it('save migrado pode ser salvo de novo como v2 e recarregado', async () => {
    const s = await getSave('old-1');
    await putSave(s);
    expect((await getSave('old-1')).saveVersion).toBe(9);
  });
  it('v1 inválido continua sendo recusado', async () => {
    await put({ ...v1(), id: 'old-bad', world: { ...v1().world, coins: -1 } });
    await expect(getSave('old-bad')).rejects.toThrow(/corrompido/);
  });
  it('v2 recusa grade inconsistente e tecnologia desconhecida', async () => {
    const c = newCampaign('x', undefined, 3);
    c.world.cells = [];
    await expect(putSave(c)).rejects.toThrow(/inválido/);
    const d = newCampaign('y', undefined, 3);
    d.world.techs = ['attack', 'hack'];
    await expect(putSave(d)).rejects.toThrow(/inválido/);
  });
});

describe('migração v2 → v3 e consistência do schema novo', () => {
  const v2 = () => ({
    id: 'v2-1',
    name: 'Herói v2',
    saveVersion: 2,
    language: 'python',
    updatedAt: 5,
    code: 'while True:\n    attack()\n',
    settings: { defaultSpeed: 8, autosave: true },
    world: {
      seed: 3,
      rng: 9,
      tick: 700,
      level: 5,
      xp: 2,
      coins: 90,
      jelly: 33,
      techs: ['attack', 'collect', 'while', 'movement', 'arena2'],
      introDone: true,
      w: 2,
      h: 2,
      x: 1,
      y: 1,
      objectives: ['explorer'],
      cells: [0, 1, 2, 3].map((i) => ({
        alive: i !== 2,
        hp: i !== 2 ? 10 : 0,
        respawnAt: i === 2 ? 900 : 0,
        variant: 0.5,
        loot: { coins: i, jelly: 1 },
      })),
    },
  });
  it('v2 migra para v3 sem perder nada e com os recursos novos zerados', () => {
    const r = parseSave(v2());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.migrated).toBe(true);
    expect(r.save.saveVersion).toBe(9);
    expect(r.save.world).toMatchObject({
      coins: 90,
      jelly: 33,
      tick: 700,
      x: 1,
      y: 1,
      w: 2,
      objectives: ['explorer'],
      bones: 0,
      crystals: 0,
      cores: 0,
      energy: 0,
      runes: 0,
      fusions: [],
      nextId: 1,
    });
    expect(r.save.world.cells).toHaveLength(4);
    expect(r.save.world.cells[3]!.loot).toMatchObject({ coins: 3, jelly: 1, bones: 0 });
    expect(
      r.save.world.cells.every((c) => c.mode === 'slime' && c.surface === 'stone' && c.mon === null),
    ).toBe(true);
    expect(r.save.world.cells[2]).toMatchObject({ alive: false, respawnAt: 900 });
  });
  const v3 = () => {
    const r = parseSave(v2());
    if (!r.ok) throw new Error(r.error);
    return structuredClone(r.save);
  };
  const mon = (id: number, state = 'READY', fusion: number | null = null) => ({
    id,
    type: 'Golem',
    state,
    hp: 20,
    readyAt: 0,
    work: 0,
    willFail: false,
    power: 0,
    fusion,
    syn: null,
  });
  it('criatura em célula de slime, ids repetidos e fusão incompleta são recusados', () => {
    const a = v3();
    a.world.cells[0]!.mon = mon(1) as never;
    a.world.nextId = 5;
    expect(parseSave(a).ok).toBe(false); // modo slime com criatura
    const b = v3();
    for (const i of [0, 1]) Object.assign(b.world.cells[i]!, { mode: 'summon', mon: mon(1) });
    b.world.nextId = 5;
    expect(parseSave(b).ok).toBe(false); // ids duplicados
    const c = v3();
    Object.assign(c.world.cells[0]!, { mode: 'summon', mon: mon(1, 'FUSION_MEMBER', 9) });
    c.world.nextId = 20;
    c.world.fusions = [{ id: 9, size: 2, ax: 0, ay: 0, hp: 80, maxHp: 80 }];
    expect(parseSave(c).ok).toBe(false); // só 1 de 4 membros
  });
  it('fusão completa e criaturas válidas sobrevivem a salvar e carregar', async () => {
    const a = v3();
    for (const [i, id] of [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
    ] as const)
      Object.assign(a.world.cells[i]!, {
        mode: 'summon',
        alive: false,
        respawnAt: 9007199254740991,
        mon: mon(id, 'FUSION_MEMBER', 9),
      });
    a.world.nextId = 10;
    a.world.fusions = [{ id: 9, size: 2, ax: 0, ay: 0, hp: 60, maxHp: 80 }];
    a.id = 'fus-1';
    await putSave(a);
    const back = await getSave('fus-1');
    expect(back.world.fusions).toEqual(a.world.fusions);
    expect(back.world.cells.map((c) => c.mon?.id)).toEqual([1, 2, 3, 4]);
  });
  it('valores fora do intervalo (poder > 15, tipo desconhecido, recurso negativo) são recusados', () => {
    const a = v3();
    Object.assign(a.world.cells[0]!, { mode: 'summon', mon: { ...mon(1), power: 99 } });
    a.world.nextId = 3;
    expect(parseSave(a).ok).toBe(false);
    const b = v3();
    Object.assign(b.world.cells[0]!, { mode: 'summon', mon: { ...mon(1), type: 'Dragon' } });
    b.world.nextId = 3;
    expect(parseSave(b).ok).toBe(false);
    const c = v3();
    c.world.bones = -1;
    expect(parseSave(c).ok).toBe(false);
  });
});

describe('migração v3 → v4 (economia)', () => {
  const v3 = () => ({
    id: 'v3-1',
    name: 'Herói v3',
    saveVersion: 3,
    language: 'python',
    updatedAt: 9,
    code: 'while True:\n    attack()\n',
    settings: { defaultSpeed: 4, autosave: true },
    world: {
      seed: 3,
      rng: 9,
      tick: 4321,
      level: 6,
      xp: 1,
      coins: 120,
      jelly: 40,
      bones: 7,
      crystals: 3,
      cores: 2,
      energy: 55,
      runes: 1,
      techs: ['attack', 'collect', 'while'],
      introDone: true,
      w: 1,
      h: 1,
      x: 0,
      y: 0,
      objectives: [],
      nextId: 1,
      fusions: [],
      cells: [
        {
          alive: true,
          hp: 10,
          respawnAt: 0,
          variant: 0.5,
          loot: { coins: 0, jelly: 0, bones: 0, crystals: 0, cores: 0, energy: 0, runes: 0 },
          surface: 'stone',
          mode: 'slime',
          mon: null,
        },
      ],
    },
  });
  it('preserva tudo e não gera água, energia nem catalisadores de graça', () => {
    const r = parseSave(v3());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.migrated).toBe(true);
    expect(r.save.saveVersion).toBe(9);
    const w = r.save.world;
    expect(w).toMatchObject({
      coins: 120,
      jelly: 40,
      bones: 7,
      crystals: 3,
      cores: 2,
      energy: 55,
      runes: 1,
      tick: 4321,
      rng: 9,
      water: 0,
      catalyst: 0,
      essence: 0,
    });
    expect(w.eco.ledger.start).toBe(4321);
    expect(Object.values(w.eco.ledger.produced).every((v) => v === 0)).toBe(true);
    expect(w.eco.energyMode).toBe('off');
    expect(w.cells[0]!.bless).toBe(0);
    expect(r.save.code).toBe(v3().code);
  });
  it('v4 com contabilidade corrompida é recusado', () => {
    const r = parseSave(v3());
    if (!r.ok) throw new Error(r.error);
    const bad = structuredClone(r.save);
    bad.world.eco.ledger.ring.ids = [1, 2];
    expect(parseSave(bad).ok).toBe(false);
    const bad2 = structuredClone(r.save);
    bad2.world.eco.energyFrac = 5000;
    expect(parseSave(bad2).ok).toBe(false);
    const bad3 = structuredClone(r.save);
    bad3.world.water = -1;
    expect(parseSave(bad3).ok).toBe(false);
  });
});

describe('migração v4 → v5 (aventureiro)', () => {
  it('save v4 ganha vida e mana cheias para o nível, sem alterar mais nada', () => {
    const c = newCampaign('v4', undefined, 3);
    const { hero, ...world } = c.world;
    expect(hero.hp).toBe(100);
    const raw = { ...c, saveVersion: 4, world: { ...world, level: 5, coins: 12 } };
    const r = parseSave(raw);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.migrated).toBe(true);
    expect(r.save.saveVersion).toBe(9);
    expect(r.save.world.hero).toEqual({ hp: 132, mana: 38, hpAcc: 0, manaAcc: 0, clock: 0, downUntil: 0 });
    expect(r.save.world.coins).toBe(12);
    expect(r.save.code).toBe(c.code);
  });
  it('essência, catalisador e água de um save v4 sobrevivem à cadeia v4 → v7 (só v3 zera: nunca teve esses campos)', () => {
    const c = newCampaign('v4e', undefined, 3);
    const { hero, ...world } = c.world;
    void hero;
    const r = parseSave({ ...c, saveVersion: 4, world: { ...world, essence: 7, catalyst: 3, water: 9 } });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.save.world).toMatchObject({ essence: 7, catalyst: 3, water: 9 });
  });
  it('rejeita aventureiro inconsistente (relógio adiante do tempo)', () => {
    const c = newCampaign('x');
    const bad = { ...c, world: { ...c.world, hero: { ...c.world.hero, clock: 99 } } };
    expect(parseSave(bad).ok).toBe(false);
  });
});

describe('persistência do RPG (aventureiro e treino)', () => {
  it('derrota em andamento e treino ativo sobrevivem a salvar e carregar sem curar nem rerrolar', async () => {
    const c = newCampaign('rpg', undefined, 8);
    c.world.tick = 1000;
    c.world.hero = { hp: 37, mana: 4, hpAcc: 250, manaAcc: 500, clock: 900, downUntil: 0 };
    c.world.training = {
      active: true,
      kind: 'Skeleton',
      present: true,
      enemyHp: 31,
      nextAttack: 1100,
      spawnAt: 0,
      rng: 12345,
      kills: 4,
    };
    await putSave(c);
    const back = await getSave(c.id);
    expect(back.world.hero).toEqual(c.world.hero);
    expect(back.world.training).toEqual(c.world.training);
    const down = newCampaign('down', undefined, 8);
    down.world.tick = 500;
    down.world.hero = { hp: 0, mana: 9, hpAcc: 0, manaAcc: 0, clock: 400, downUntil: 700 };
    await putSave(down);
    expect((await getSave(down.id)).world.hero).toEqual(down.world.hero);
  });
  it('rejeita estados impossíveis (caído sem prazo, treino com inimigo morto, vida do inimigo acima do máximo)', () => {
    const c = newCampaign('x');
    const w = c.world;
    const bad = [
      { ...w, hero: { ...w.hero, hp: 0, downUntil: 0 } },
      { ...w, training: { ...w.training, active: true, present: true, enemyHp: 0 } },
      { ...w, training: { ...w.training, active: true, present: true, enemyHp: 9999 } },
      { ...w, training: { ...w.training, active: false, present: true, enemyHp: 5 } },
      { ...w, hero: { ...w.hero, hp: -1 } },
    ];
    for (const world of bad) expect(parseSave({ ...c, world }).ok).toBe(false);
  });
  it('migração v4 → v5 inclui o treino inativo', () => {
    const c = newCampaign('v4', undefined, 3);
    const { hero: _h, training: _t, ...world } = c.world;
    void _h;
    void _t;
    const r = parseSave({ ...c, saveVersion: 4, world });
    expect(r.ok && r.save.world.training.active).toBe(false);
    expect(r.ok && r.save.world.training.kills).toBe(0);
  });
});

describe('persistência do inventário (v6)', () => {
  it('migração v5 → v6 dá só a Espada do Aprendiz equipada', () => {
    const c = newCampaign('v5', undefined, 3);
    const { inv: _i, ...world } = c.world;
    void _i;
    const r = parseSave({ ...c, saveVersion: 5, world });
    expect(r.ok && r.migrated).toBe(true);
    if (!r.ok) return;
    expect(r.save.saveVersion).toBe(9);
    expect(r.save.world.inv.items).toEqual([{ uid: 1, def: 'apprentice_sword', level: 0, ench: [] }]);
    expect(r.save.world.inv.equipped).toEqual({ weapon: 1 });
  });
  it('instâncias e slots sobrevivem a salvar e carregar', async () => {
    const c = newCampaign('inv', undefined, 4);
    c.world.inv = {
      items: [
        { uid: 1, def: 'apprentice_sword', level: 0, ench: [] },
        { uid: 4, def: 'bone_sword', level: 0, ench: [] },
        { uid: 7, def: 'runic_shield', level: 0, ench: [] },
      ],
      equipped: { weapon: 4, offhand: 7 },
      nextItem: 8,
    };
    await putSave(c);
    expect((await getSave(c.id)).world.inv).toEqual(c.world.inv);
  });
  it('rejeita inventário impossível', () => {
    const c = newCampaign('x');
    const inv = c.world.inv;
    const item = (uid: number, def: string) => ({ uid, def, level: 0, ench: [] });
    const bad = [
      { ...inv, items: [...inv.items, item(1, 'bone_sword')], nextItem: 5 }, // uid repetido
      { ...inv, items: [item(1, 'inexistente')] },
      { ...inv, equipped: { weapon: 1, helm: 1 } }, // espada num slot de elmo
      { ...inv, equipped: { weapon: 9 } }, // uid ausente
      {
        items: [item(1, 'arcane_staff'), item(2, 'runic_shield')],
        equipped: { weapon: 1, offhand: 2 },
        nextItem: 3,
      }, // duas mãos + escudo
    ];
    for (const i of bad) expect(parseSave({ ...c, world: { ...c.world, inv: i } }).ok).toBe(false);
  });
});

describe('persistência de habilidades e efeitos (v7)', () => {
  it('migração v6 → v7: sem recargas, sem efeitos, mochila vazia', () => {
    const c = newCampaign('v6', undefined, 3);
    const { skills: _s, bag: _b, ...world } = c.world;
    void _s;
    void _b;
    const r = parseSave({ ...c, saveVersion: 6, world });
    expect(r.ok && r.save.world.skills).toEqual({ cd: {}, fx: [] });
    expect(r.ok && r.save.world.bag).toEqual({});
  });
  it('recargas e efeitos sobrevivem a salvar e carregar (nada reinicia de graça)', async () => {
    const c = newCampaign('fx', undefined, 5);
    c.world.tick = 500;
    c.world.skills = { cd: { power_strike: 620 }, fx: [{ id: 'fury', until: 800, next: 0, power: 8 }] };
    c.world.bag = { minor_health: 3 };
    await putSave(c);
    const back = await getSave(c.id);
    expect(back.world.skills).toEqual(c.world.skills);
    expect(back.world.bag).toEqual({ minor_health: 3 });
  });
  it('rejeita efeito repetido, habilidade desconhecida e efeito já expirado', () => {
    const c = newCampaign('x');
    const w = { ...c.world, tick: 100 };
    const fx = (id: string, until: number) => ({ id, until, next: 0, power: 1 });
    const bad = [
      { cd: {}, fx: [fx('fury', 200), fx('fury', 300)] },
      { cd: { inexistente: 5 }, fx: [] },
      { cd: {}, fx: [fx('fury', 50)] },
      { cd: {}, fx: [fx('inexistente', 200)] },
    ];
    for (const skills of bad) expect(parseSave({ ...c, world: { ...w, skills } }).ok).toBe(false);
  });
});
