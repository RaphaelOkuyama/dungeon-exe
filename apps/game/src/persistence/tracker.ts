/**
 * Consistência do autosave.
 *
 * Causa raiz (investigada na implementação 03): `save()` capturava o snapshot, esperava o IndexedDB e
 * então zerava `dirty` incondicionalmente. Snapshots do worker que chegavam durante essa espera
 * (fim do script, eventos de respawn) eram marcados como "salvos" sem estarem; o inverso também
 * ocorria: eventos posteriores ao `set` reacendiam `dirty` logo após "Salvo". Além disso, dois
 * `putSave` simultâneos (autosave + manual + Menu) abriam conexões independentes e podiam gravar
 * fora de ordem, deixando o snapshot mais antigo como versão final.
 *
 * Correção: cada snapshot do worker carrega `rev` monotônico; o tracker compara revisões em vez de
 * booleanos, e as gravações passam por uma fila serial que descarta gravações dominadas.
 */
export interface SaveMark {
  world: number;
  code: number;
}

export class SaveTracker {
  private worldRev = 0; // maior rev de snapshot que mudou o mundo
  private codeRev = 0;
  private savedWorld = 0;
  private savedCode = 0;

  noteSnapshot(rev: number, changed: boolean) {
    if (changed && rev > this.worldRev) this.worldRev = rev;
  }
  noteCode() {
    this.codeRev++;
  }
  get dirty() {
    return this.worldRev > this.savedWorld || this.codeRev > this.savedCode;
  }
  /** Marca o que uma gravação iniciada agora cobre (snapshot atual + código atual). */
  begin(snapshotRev: number): SaveMark {
    return { world: Math.max(snapshotRev, this.savedWorld), code: this.codeRev };
  }
  /** Já existe gravação concluída igual ou mais nova? */
  dominated(m: SaveMark) {
    return m.world <= this.savedWorld && m.code <= this.savedCode && (m.world > 0 || m.code > 0);
  }
  /** Registra gravação concluída; devolve false se uma mais nova já tinha sido confirmada. */
  commit(m: SaveMark): boolean {
    const newer = m.world >= this.savedWorld && m.code >= this.savedCode;
    this.savedWorld = Math.max(this.savedWorld, m.world);
    this.savedCode = Math.max(this.savedCode, m.code);
    return newer;
  }
}

/** Fila global: uma gravação por vez, na ordem de pedido. Uma falha não trava as seguintes. */
let chain: Promise<unknown> = Promise.resolve();
export function serially<T>(job: () => Promise<T>): Promise<T> {
  const run = chain.then(job, job);
  chain = run.catch(() => undefined);
  return run;
}

/** Grava `job` pela fila, a menos que uma gravação mais nova já tenha sido confirmada. */
export async function saveOrdered(
  tracker: SaveTracker,
  mark: SaveMark,
  job: () => Promise<void>,
): Promise<boolean> {
  return serially(async () => {
    if (tracker.dominated(mark)) return false;
    await job();
    return tracker.commit(mark);
  });
}
