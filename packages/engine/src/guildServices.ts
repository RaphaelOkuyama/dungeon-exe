import type { ResourceId } from './creatures';
import type { World } from './world';

export type Payload =
  | null
  | boolean
  | number
  | string
  | { kind: 'list' | 'tuple'; items: Payload[] }
  | { kind: 'dict'; items: [string, Payload][] }
  | { kind: 'float'; value: number };

export const GUILD_LIMITS = { messages: 256, inbox: 32, records: 128, keys: 64, wait: 10_000 } as const;

export function validPayload(value: unknown): value is Payload {
  let budget = 256;
  const visit = (v: unknown, depth: number): boolean => {
    if (--budget < 0 || depth > 6) return false;
    if (v === null || typeof v === 'boolean') return true;
    if (typeof v === 'number') return Number.isFinite(v);
    if (typeof v === 'string') return v.length <= 256;
    if (!v || typeof v !== 'object') return false;
    const p = v as { kind?: unknown; items?: unknown; value?: unknown };
    if (p.kind === 'float') return typeof p.value === 'number' && Number.isFinite(p.value);
    if (!Array.isArray(p.items) || p.items.length > 64) return false;
    if (p.kind === 'list' || p.kind === 'tuple') return p.items.every((x) => visit(x, depth + 1));
    return (
      p.kind === 'dict' &&
      p.items.every(
        (pair) =>
          Array.isArray(pair) &&
          pair.length === 2 &&
          typeof pair[0] === 'string' &&
          pair[0].length <= 64 &&
          visit(pair[1], depth + 1),
      )
    );
  };
  return visit(value, 0);
}

interface Owner {
  actor: number;
  run: number;
}
export interface Reservation extends Owner {
  id: number;
  resource: ResourceId;
  amount: number;
  remaining: number;
  created: number;
  expires: number;
  state: 'ACTIVE' | 'PARTIALLY_CONSUMED' | 'CONSUMED' | 'RELEASED' | 'EXPIRED';
}
export interface GuildMessage {
  id: number;
  from: number;
  to: number;
  sent: number;
  at: number;
  value: Payload;
}
export interface GuildPermit extends Owner {
  acquired: number;
}
export interface GuildTicket extends Owner {
  id: number;
  expires: number;
}
export interface GuildLock {
  key: string;
  capacity: number;
  owners: GuildPermit[];
  waiting: GuildTicket[];
}
export interface GuildTask {
  id: number;
  queue: string;
  creator: number;
  value: Payload;
  created: number;
  owner: Owner | null;
  until: number;
  attempts: number;
  status: 'PENDING' | 'CLAIMED' | 'COMPLETED' | 'FAILED' | 'RETRYABLE';
}
export interface GuildServicesState {
  rev: number;
  next: number;
  reservations: Reservation[];
  messages: GuildMessage[];
  memory: { key: string; value: Payload; rev: number }[];
  locks: GuildLock[];
  tasks: GuildTask[];
  tiles?: (Owner & { x: number; y: number; until: number })[];
}
export const newGuildServices = (): GuildServicesState => ({
  rev: 0,
  next: 1,
  reservations: [],
  messages: [],
  memory: [],
  locks: [],
  tasks: [],
});

const same = (a: Owner, b: Owner) => a.actor === b.actor && a.run === b.run;
const live = (r: Reservation, tick: number) =>
  r.remaining > 0 && r.expires > tick && (r.state === 'ACTIVE' || r.state === 'PARTIALLY_CONSUMED');

export class GuildServices {
  constructor(private readonly world: World) {}
  get state() {
    return this.world.state.guild?.services;
  }
  private get tick() {
    return this.world.state.tick;
  }
  private get owner(): Owner {
    return { actor: this.world.adventurerId, run: this.world.executionId };
  }
  private changed() {
    if (this.state) this.state.rev++;
  }

  private announce(category: 'mensagens' | 'sincronização', text: string) {
    this.world.emit({ type: 'GUILD_ACTIVITY', tick: this.tick, category, text });
  }

  reserved(resource: ResourceId, ignoreOwn = false): number {
    const reservations = this.state?.reservations;
    if (!reservations?.length) return 0;
    const owner = this.owner;
    let n = 0;
    for (const r of reservations) {
      if (r.resource === resource && live(r, this.tick) && (!ignoreOwn || !same(r, owner))) n += r.remaining;
    }
    return n;
  }

  reserve(resource: ResourceId, amount: number, ttl: number): number | null {
    const s = this.state;
    if (!s || amount > this.world.stock(resource) - this.reserved(resource)) return null;
    if (s.reservations.length >= GUILD_LIMITS.records) {
      const old = s.reservations.findIndex((r) => !live(r, this.tick));
      if (old < 0) return null;
      s.reservations.splice(old, 1);
    }
    const id = s.next++;
    s.reservations.push({
      ...this.owner,
      id,
      resource,
      amount,
      remaining: amount,
      created: this.tick,
      expires: this.tick + ttl,
      state: 'ACTIVE',
    });
    this.changed();
    this.world.guildObjective('guild_reserved');
    return id;
  }

  reservation(id: number): Reservation | undefined {
    return this.state?.reservations.find((r) => r.id === id && same(r, this.owner));
  }

  release(id: number): boolean {
    const r = this.reservation(id);
    if (!r || !live(r, this.tick)) return false;
    r.state = 'RELEASED';
    this.changed();
    if (this.world.state.base) this.world.base.wake();
    return true;
  }

  consume(resource: ResourceId, amount: number) {
    const owner = this.owner;
    for (const r of this.state?.reservations ?? []) {
      if (r.resource !== resource || !live(r, this.tick) || !same(r, owner)) continue;
      const used = Math.min(amount, r.remaining);
      if (!used) break;
      amount -= used;
      r.remaining -= used;
      r.state = r.remaining ? 'PARTIALLY_CONSUMED' : 'CONSUMED';
      this.changed();
    }
  }

  send(to: readonly number[], value: Payload): boolean {
    const s = this.state;
    const g = this.world.state.guild;
    if (
      !s ||
      !g ||
      !to.length ||
      s.messages.length + to.length > GUILD_LIMITS.messages ||
      !to.every(
        (id) =>
          (id === 1 || g.members[id - 2]?.id === id) &&
          s.messages.filter((m) => m.to === id).length < GUILD_LIMITS.inbox,
      )
    )
      return false;
    for (const id of to)
      s.messages.push({
        id: s.next++,
        from: this.owner.actor,
        to: id,
        sent: this.tick,
        at: this.tick + 1,
        value: structuredClone(value),
      });
    this.changed();
    if (to.some((id) => id !== this.owner.actor)) this.world.guildObjective('guild_send');
    this.announce('mensagens', `Mensagem enviada para ${to.map((id) => `#${id}`).join(', ')}.`);
    return true;
  }

  hasMessage(actor: number): boolean {
    return !!this.state?.messages.some((m) => m.to === actor && m.at <= this.tick);
  }

  receive(actor: number): GuildMessage | undefined {
    const messages = this.state?.messages;
    const at = messages?.findIndex((m) => m.to === actor && m.at <= this.tick) ?? -1;
    if (!messages || at < 0) return undefined;
    this.changed();
    const message = messages.splice(at, 1)[0]!;
    if (message.from !== actor) this.world.guildObjective('guild_receive');
    this.announce('mensagens', `Mensagem #${message.id} recebida de #${message.from}.`);
    return message;
  }

  read(key: string): Payload | undefined {
    return this.state?.memory.find((record) => record.key === key)?.value;
  }

  write(key: string, value: Payload): boolean {
    const s = this.state;
    if (!s) return false;
    const record = s.memory.find((entry) => entry.key === key);
    if (!record && s.memory.length >= GUILD_LIMITS.keys) return false;
    this.changed();
    if (record) Object.assign(record, { value: structuredClone(value), rev: s.rev });
    else s.memory.push({ key, value: structuredClone(value), rev: s.rev });
    return true;
  }

  add(key: string, delta: number): number | null {
    const old = this.read(key) ?? 0;
    if (typeof old !== 'number' || !Number.isSafeInteger(old + delta)) return null;
    if (!this.write(key, old + delta)) return null;
    this.world.guildObjective('guild_atomic');
    return old + delta;
  }

  queueLock(
    key: string,
    capacity: number,
    timeout: number,
  ): { ready: () => boolean; finish: () => boolean } | undefined {
    const s = this.state;
    if (!s) return undefined;
    const owner = this.owner;
    let lock = s.locks.find((entry) => entry.key === key);
    if (!lock) {
      if (s.locks.length >= GUILD_LIMITS.keys) return undefined;
      lock = { key, capacity, owners: [], waiting: [] };
      s.locks.push(lock);
    }
    if (lock.capacity !== capacity || lock.owners.some((o) => same(o, owner))) return undefined;
    const ticket = { ...owner, id: s.next++, expires: this.tick + timeout };
    const entry = lock;
    entry.waiting.push(ticket);
    this.changed();
    const ready = () => entry.waiting[0] === ticket && entry.owners.length < entry.capacity;
    return {
      ready,
      finish: () => {
        const i = entry.waiting.indexOf(ticket);
        if (i < 0) return false;
        const granted = ready() && this.tick <= ticket.expires;
        entry.waiting.splice(i, 1);
        if (granted) {
          entry.owners.push({ ...owner, acquired: this.tick });
          this.world.guildObjective(key.startsWith('L:') ? 'guild_lock' : 'guild_semaphore');
        }
        this.announce(
          'sincronização',
          granted ? `Permissão adquirida: ${key.slice(2)}.` : `Prazo de espera atingido: ${key.slice(2)}.`,
        );
        this.changed();
        return granted;
      },
    };
  }

  unlock(key: string): boolean {
    const lock = this.state?.locks.find((entry) => entry.key === key);
    const i = lock?.owners.findIndex((o) => same(o, this.owner)) ?? -1;
    if (!lock || i < 0) return false;
    lock.owners.splice(i, 1);
    this.changed();
    this.announce('sincronização', `Permissão liberada: ${key.slice(2)}.`);
    return true;
  }

  reserveTile(x: number, y: number, timeout: number): boolean {
    const s = this.state;
    if (
      !s ||
      !this.world.cellAt(x, y) ||
      this.world.state.dun.active ||
      this.world.state.enc?.active ||
      this.world.state.training.active
    )
      return false;
    const tiles = (s.tiles ??= []);
    if (tiles.length >= 64 || tiles.some((p) => p.x === x && p.y === y && p.until > this.tick)) return false;
    tiles.push({ ...this.owner, x, y, until: this.tick + timeout });
    this.changed();
    return true;
  }

  releaseTile(x: number, y: number): boolean {
    const tiles = this.state?.tiles;
    const i = tiles?.findIndex((p) => p.x === x && p.y === y && same(p, this.owner)) ?? -1;
    if (!tiles || i < 0) return false;
    tiles.splice(i, 1);
    this.changed();
    return true;
  }

  tileBusy(x: number, y: number): boolean {
    return !!this.state?.tiles?.some(
      (p) => p.x === x && p.y === y && p.until > this.tick && !same(p, this.owner),
    );
  }

  deadlockedActors(): number[] {
    const edges = new Map<number, Set<number>>();
    for (const lock of this.state?.locks ?? []) {
      for (const waiting of lock.waiting) {
        const set = edges.get(waiting.actor) ?? new Set<number>();
        for (const owner of lock.owners) set.add(owner.actor);
        edges.set(waiting.actor, set);
      }
    }
    return [...edges.keys()]
      .filter((actor) => {
        const queue = [...(edges.get(actor) ?? [])];
        const seen = new Set<number>();
        for (let i = 0; i < queue.length; i++) {
          const id = queue[i]!;
          if (id === actor) return true;
          if (seen.has(id)) continue;
          seen.add(id);
          queue.push(...(edges.get(id) ?? []));
        }
        return false;
      })
      .sort((a, b) => a - b);
  }

  enqueue(queue: string, value: Payload): number | null {
    const s = this.state;
    if (!s) return null;
    if (s.tasks.length >= GUILD_LIMITS.records) {
      const old = s.tasks.findIndex((t) => t.status === 'COMPLETED' || t.status === 'FAILED');
      if (old < 0) return null;
      s.tasks.splice(old, 1);
    }
    const id = s.next++;
    s.tasks.push({
      id,
      queue,
      creator: this.owner.actor,
      value: structuredClone(value),
      created: this.tick,
      status: 'PENDING',
      owner: null,
      until: 0,
      attempts: 0,
    });
    this.changed();
    return id;
  }

  claim(queue: string): GuildTask | undefined {
    const task = this.state?.tasks.find(
      (t) => t.queue === queue && (t.status === 'PENDING' || t.status === 'RETRYABLE'),
    );
    if (!task) return undefined;
    task.owner = this.owner;
    task.status = 'CLAIMED';
    task.until = this.tick + 1_000;
    task.attempts++;
    this.changed();
    return task;
  }

  resolveTask(id: number, complete: boolean): boolean {
    const task = this.state?.tasks.find((t) => t.id === id);
    if (!task?.owner || !same(task.owner, this.owner) || task.until <= this.tick) return false;
    this.releaseTask(task, complete);
    if (complete) {
      this.world.guildObjective('guild_task');
      if (task.attempts > 1) this.world.guildObjective('guild_retry');
    }
    return true;
  }

  private releaseTask(task: GuildTask, complete: boolean) {
    task.owner = null;
    task.until = 0;
    task.status = complete ? 'COMPLETED' : task.attempts < 3 ? 'RETRYABLE' : 'FAILED';
    this.changed();
  }

  expire() {
    for (const r of this.state?.reservations ?? []) {
      if (r.expires <= this.tick && (r.state === 'ACTIVE' || r.state === 'PARTIALLY_CONSUMED')) {
        r.state = 'EXPIRED';
        this.changed();
        if (this.world.state.base) this.world.base.wake();
      }
    }
    for (const t of this.state?.tasks ?? []) if (t.owner && t.until <= this.tick) this.releaseTask(t, false);
    for (const lock of this.state?.locks ?? []) {
      const count = lock.waiting.length;
      lock.waiting = lock.waiting.filter((ticket) => ticket.expires >= this.tick);
      if (count !== lock.waiting.length) this.changed();
    }
    const s = this.state;
    if (s?.tiles?.some((p) => p.until <= this.tick)) {
      s.tiles = s.tiles.filter((p) => p.until > this.tick);
      this.changed();
    }
  }

  nextDue(): number {
    let n = Infinity;
    const s = this.state;
    if (!s) return n;
    for (const m of s.messages) if (m.at > this.tick) n = Math.min(n, m.at);
    for (const t of s.tasks) if (t.owner && t.until > this.tick) n = Math.min(n, t.until);
    for (const r of s.reservations) if (live(r, this.tick)) n = Math.min(n, r.expires);
    for (const p of s.tiles ?? []) if (p.until > this.tick) n = Math.min(n, p.until);
    return n;
  }

  end(owner: Owner, allRuns = false) {
    const s = this.state;
    if (!s) return;
    const owns = (o: Owner) => (allRuns ? o.actor === owner.actor : same(o, owner));
    for (const r of s.reservations)
      if (owns(r) && live(r, this.tick)) {
        r.state = 'RELEASED';
        this.changed();
        if (this.world.state.base) this.world.base.wake();
      }
    for (const lock of s.locks) {
      const size = lock.owners.length + lock.waiting.length;
      lock.owners = lock.owners.filter((o) => !owns(o));
      lock.waiting = lock.waiting.filter((o) => !owns(o));
      if (size !== lock.owners.length + lock.waiting.length) this.changed();
    }
    for (const t of s.tasks) if (t.owner && owns(t.owner)) this.releaseTask(t, false);
    if (s.tiles?.some(owns)) {
      s.tiles = s.tiles.filter((p) => !owns(p));
      this.changed();
    }
  }
}
