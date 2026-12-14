import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { getSave, newCampaign, putSave } from './db';
import { SaveTracker, saveOrdered, serially } from './tracker';

const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

describe('autosave: regressão da corrida', () => {
  it('snapshot que chega durante a gravação NÃO é marcado como salvo (bug original)', async () => {
    const t = new SaveTracker();
    t.noteSnapshot(5, true);
    const mark = t.begin(5);
    t.noteSnapshot(6, true); // fim do script chega enquanto o IndexedDB grava
    await saveOrdered(t, mark, () => delay(5));
    expect(t.dirty).toBe(true); // antes: dirty era zerado incondicionalmente
  });
  it('depois de "Salvo", snapshot sem mudança não reacende dirty; com mudança, sim', async () => {
    const t = new SaveTracker();
    t.noteSnapshot(3, true);
    await saveOrdered(t, t.begin(3), async () => {});
    expect(t.dirty).toBe(false);
    t.noteSnapshot(4, false);
    expect(t.dirty).toBe(false);
    t.noteSnapshot(5, true);
    expect(t.dirty).toBe(true);
  });
  it('edição de código durante a gravação continua suja', async () => {
    const t = new SaveTracker();
    t.noteCode();
    const mark = t.begin(0);
    t.noteCode();
    await saveOrdered(t, mark, async () => {});
    expect(t.dirty).toBe(true);
  });
  it('gravações concorrentes executam em ordem de pedido e a antiga não sobrescreve a nova', async () => {
    const order: number[] = [];
    await Promise.all([
      serially(async () => (await delay(20), order.push(1))),
      serially(async () => (await delay(1), order.push(2))),
      serially(async () => void order.push(3)),
    ]);
    expect(order).toEqual([1, 2, 3]);
  });
  it('gravação dominada é descartada: o save mais novo permanece no IndexedDB', async () => {
    const c = newCampaign('Corrida', undefined, 3);
    await putSave(c);
    const t = new SaveTracker();
    const older = { ...c, world: { ...c.world, coins: 1 } };
    const newer = { ...c, world: { ...c.world, coins: 9 } };
    const mOld = t.begin(1);
    const mNew = t.begin(2);
    // o mais novo é pedido depois, mas o mais antigo demora mais no disco
    const pNew = saveOrdered(t, mNew, () => putSave(newer));
    const pOld = saveOrdered(t, mOld, () => putSave(older));
    expect(await pNew).toBe(true);
    expect(await pOld).toBe(false); // dominado: nem chega a gravar
    expect((await getSave(c.id)).world.coins).toBe(9);
  });
  it('falha em uma gravação não trava as seguintes', async () => {
    const t = new SaveTracker();
    await expect(saveOrdered(t, t.begin(1), () => Promise.reject(new Error('disco')))).rejects.toThrow(
      'disco',
    );
    expect(await saveOrdered(t, t.begin(2), async () => {})).toBe(true);
  });
});
