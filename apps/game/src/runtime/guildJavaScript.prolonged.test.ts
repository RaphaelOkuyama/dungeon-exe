import { writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { WorldState } from '@dungeon/engine';
import { cSource, cppSource, csharpSource, goSource, javaSource, rustSource } from '@dungeon/scripting';
import journey09 from '../../../../docs/benchmarks/journey-09-world.json';
import { GuildSession } from './guildSession';

/**
 * Execução prolongada de uma guilda de 32 membros em JavaScript ou Java sobre a campanha legítima da 09 (`journey-09-world.json`).
 * O líder distribui tarefas; quatro grupos de agentes produzem, reivindicam tarefas sob trava, trocam mensagens e
 * somam contadores atômicos. Mede janelas de 50.000 ticks: produção, erros, serviços pendentes e tempo de parede.
 * PROLONGED_JAVA=1 usa as mesmas variáveis com o prefixo PROLONGED_JAVA.
 * PROLONGED_JS=1 [PROLONGED_JS_TICKS=600000] [PROLONGED_JS_OUT=docs/benchmarks/guild-js-prolonged-14.1.json]
 */
const LEADER = `let n = 0;
while (true) {
  for (let i = 0; i < 8; i++) enqueue_task("lote", n++);
  for (let k = 0; k < 40; k++) { attack(); collect(); }
}`;
const ROLES = [
  'while (true) { attack(); collect(); }',
  `while (true) {
  if (acquire_lock("oficina", 60)) {
    const t = claim_task("lote");
    if (t !== null) { atomic_add("feitos", 1); complete_task(t[0]); }
    release_lock("oficina");
  }
  wait(25);
}`,
  `const id = get_self_id();
while (true) {
  send_message(id + 4 > 32 ? 2 : id + 4, id);
  const m = wait_message(80);
  if (m !== null) atomic_add("mensagens", 1);
  attack(); collect();
}`,
  `while (true) {
  const t = claim_task("lote");
  if (t !== null) { atomic_add("feitos", 1); complete_task(t[0]); } else wait(40);
}`,
];

/** Os mesmos papéis: só mudam a declaração de tipos, a leitura das mensagens e o método main. */
const java = (source: string) =>
  javaSource(
    source
      .replace('let n = 0', 'int n = 0')
      .replaceAll('let ', 'int ')
      .replace('const id', 'int id')
      .replace('const m ', 'Object[] m ')
      .replace('const t ', 'Object[] t ')
      .replaceAll('!== null', '!= null')
      .replace('complete_task(t[0])', 'complete_task((int) t[0])'),
  );

const csharp = (source: string) =>
  csharpSource(
    source
      .replaceAll('let ', 'int ')
      .replace('const id', 'int id')
      .replace('const m ', 'object[] m ')
      .replace('const t ', 'object[] t ')
      .replaceAll('!== null', '!= null')
      .replace('complete_task(t[0])', 'complete_task((int)t[0])'),
  );

/** Papéis em Go escritos à mão: a mesma ordem de chamadas, com comma-ok onde a API pode faltar. */
const GO_ROLES: Record<string, string> = {
  [LEADER]: goSource(
    '\tn := 0\n\tfor {\n\t\tfor range 8 {\n\t\t\tenqueue_task("lote", n)\n\t\t\tn++\n\t\t}\n\t\tfor range 40 {\n\t\t\tattack()\n\t\t\tcollect()\n\t\t}\n\t}',
  ),
  [ROLES[0]!]: goSource('\tfor {\n\t\tattack()\n\t\tcollect()\n\t}'),
  [ROLES[1]!]: goSource(`\tfor {
\t\tif acquire_lock("oficina", 60) {
\t\t\tif t := claim_task("lote"); t != nil {
\t\t\t\tatomic_add("feitos", 1)
\t\t\t\tcomplete_task(t[0].(int))
\t\t\t}
\t\t\trelease_lock("oficina")
\t\t}
\t\twait(25)
\t}`),
  [ROLES[2]!]: goSource(`\tid := get_self_id()
\tfor {
\t\tto := id + 4
\t\tif to > 32 {
\t\t\tto = 2
\t\t}
\t\tsend_message(to, id)
\t\tif m := wait_message(80); m != nil {
\t\t\tatomic_add("mensagens", 1)
\t\t}
\t\tattack()
\t\tcollect()
\t}`),
  [ROLES[3]!]: goSource(`\tfor {
\t\tif t := claim_task("lote"); t != nil {
\t\t\tatomic_add("feitos", 1)
\t\t\tcomplete_task(t[0].(int))
\t\t} else {
\t\t\twait(40)
\t\t}
\t}`),
};
const go = (source: string) => GO_ROLES[source]!;

/** Papéis em C: a mesma ordem de chamadas; valores vão como Value e saídas opcionais por ponteiro. */
const C_ROLES: Record<string, string> = {
  [LEADER]: cSource(`    int n = 0;
    long id;
    while (true) {
        for (int i = 0; i < 8; i++) enqueue_task("lote", value_int(n++), &id);
        for (int k = 0; k < 40; k++) {
            attack();
            collect();
        }
    }`),
  [ROLES[0]!]: cSource('    while (true) {\n        attack();\n        collect();\n    }'),
  [ROLES[1]!]: cSource(`    long total;
    while (true) {
        if (acquire_lock("oficina", 60)) {
            ValueArray t = claim_task("lote");
            if (t.len > 0) {
                atomic_add("feitos", 1, &total);
                complete_task(t.items[0].i);
            }
            release_lock("oficina");
        }
        wait(25);
    }`),
  [ROLES[2]!]: cSource(`    int id = get_self_id();
    long total;
    while (true) {
        send_message(id + 4 > 32 ? 2 : id + 4, value_int(id));
        ValueArray m = wait_message(80);
        if (m.len > 0) atomic_add("mensagens", 1, &total);
        attack();
        collect();
    }`),
  [ROLES[3]!]: cSource(`    long total;
    while (true) {
        ValueArray t = claim_task("lote");
        if (t.len > 0) {
            atomic_add("feitos", 1, &total);
            complete_task(t.items[0].i);
        } else {
            wait(40);
        }
    }`),
};
const c = (source: string) => C_ROLES[source]!;
const CPP_ROLES: Record<string, string> = {
  [LEADER]: cppSource(`    int n = 0;
    while (true) {
        for (int i = 0; i < 8; i++) enqueue_task("lote", Value(n++));
        for (int k = 0; k < 40; k++) {
            attack();
            collect();
        }
    }`),
  [ROLES[0]!]: cppSource('    while (true) {\n        attack();\n        collect();\n    }'),
  [ROLES[1]!]: cppSource(`    while (true) {
        if (acquire_lock("oficina", 60)) {
            auto t = claim_task("lote");
            if (!t.empty()) {
                atomic_add("feitos", 1);
                complete_task(t[0].as_int());
            }
            release_lock("oficina");
        }
        wait(25);
    }`),
  [ROLES[2]!]: cppSource(`    int id = get_self_id();
    while (true) {
        send_message(id + 4 > 32 ? 2 : id + 4, Value(id));
        if (!wait_message(80).empty()) atomic_add("mensagens", 1);
        attack();
        collect();
    }`),
  [ROLES[3]!]: cppSource(`    while (true) {
        auto t = claim_task("lote");
        if (!t.empty()) {
            atomic_add("feitos", 1);
            complete_task(t[0].as_int());
        } else {
            wait(40);
        }
    }`),
};
const cpp = (source: string) => CPP_ROLES[source]!;
const RUST_ROLES: Record<string, string> = {
  [LEADER]: rustSource(`    let mut n = 0;
    loop {
        for _ in 0..8 { enqueue_task("lote", Value::from(n)); n += 1; }
        for _ in 0..40 {
            attack();
            collect();
        }
    }`),
  [ROLES[0]!]: rustSource('    loop {\n        attack();\n        collect();\n    }'),
  [ROLES[1]!]: rustSource(`    loop {
        if acquire_lock("oficina", 60) {
            let t = claim_task("lote");
            if !t.is_empty() {
                atomic_add("feitos", 1);
                complete_task(t[0].as_i64());
            }
            release_lock("oficina");
        }
        wait(25);
    }`),
  [ROLES[2]!]: rustSource(`    let id = get_self_id();
    loop {
        let dest = if id + 4 > 32 { 2 } else { id + 4 };
        send_message(dest, Value::from(id));
        if !wait_message(80).is_empty() { atomic_add("mensagens", 1); }
        attack();
        collect();
    }`),
  [ROLES[3]!]: rustSource(`    loop {
        let t = claim_task("lote");
        if !t.is_empty() {
            atomic_add("feitos", 1);
            complete_task(t[0].as_i64());
        } else {
            wait(25);
        }
    }`),
};
const rust = (source: string) => RUST_ROLES[source]!;

for (const [language, env, write] of [
  ['javascript', 'PROLONGED_JS', (source: string) => source],
  ['java', 'PROLONGED_JAVA', java],
  ['csharp', 'PROLONGED_CSHARP', csharp],
  ['go', 'PROLONGED_GO', go],
  ['c', 'PROLONGED_C', c],
  ['cpp', 'PROLONGED_CPP', cpp],
  ['rust', 'PROLONGED_RUST', rust],
] as const)
  it.runIf(!!process.env[env])(
    `guilda ${language} de 32 membros mantém produção e serviços estáveis`,
    () => {
      const total = Number(process.env[`${env}_TICKS`] ?? 600_000);
      const g = new GuildSession(structuredClone(journey09 as unknown as WorldState), 'Guilda', language);
      const w = g.world.state;
      expect(w.guild!.members.length).toBe(31);
      g.run(1, write(LEADER));
      for (const m of w.guild!.members) g.run(m.id, write(ROLES[m.id % ROLES.length]!));
      const windows: Record<string, number>[] = [];
      const start = w.tick;
      const gc = (globalThis as typeof globalThis & { gc?: () => void }).gc;
      let jelly = w.eco.ledger.produced.jelly ?? 0;
      for (let t = 0; t < total; t += 50_000) {
        const wall = performance.now();
        g.advance(50_000);
        const ms = Math.round(performance.now() - wall);
        const eventsDelivered = g.snapshot().events.length;
        const services = w.guild!.services!;
        const produced = w.eco.ledger.produced.jelly ?? 0;
        const heapBytes = process.memoryUsage().heapUsed;
        gc?.();
        windows.push({
          tick: w.tick - start,
          jelly: produced - jelly,
          errors: g.members.filter((m) => m.session.runState === 'ERROR').length,
          running: g.members.filter((m) => m.session.runState === 'RUNNING').length,
          pendingTasks: services.tasks.filter((x) => x.status === 'PENDING' || x.status === 'RETRYABLE')
            .length,
          taskRecords: services.tasks.length,
          messages: services.messages.length,
          lockOwners: services.locks.reduce((n, l) => n + l.owners.length, 0),
          reservationRecords: services.reservations.length,
          killedAtMax: Math.max(...g.members.map((m) => m.session.stats.killedAt.length)),
          eventsDelivered,
          heapBytes,
          ...(gc ? { heapAfterGcBytes: process.memoryUsage().heapUsed } : {}),
          ms,
        });
        jelly = produced;
      }
      const memory = Object.fromEntries(w.guild!.services!.memory.map((m) => [m.key, m.value]));
      const errors = g.members.flatMap((m) => m.session.diagnostics.map((d) => `${m.id}: ${d.message}`));
      g.stopAll();
      const after = w.guild!.services!;
      const report = {
        agents: g.members.length,
        ticks: w.tick - start,
        windows,
        memory,
        errors,
        afterStop: {
          lockOwners: after.locks.reduce((n, l) => n + l.owners.length + l.waiting.length, 0),
          claimed: after.tasks.filter((x) => x.status === 'CLAIMED').length,
          tiles: after.tiles?.length ?? 0,
          liveReservations: after.reservations.filter(
            (r) => r.state === 'ACTIVE' || r.state === 'PARTIALLY_CONSUMED',
          ).length,
        },
      };
      console.log(env, JSON.stringify(report));
      const out = process.env[`${env}_OUT`];
      if (out) writeFileSync(out, JSON.stringify(report, null, 1) + '\n');
      expect(errors).toEqual([]);
      expect(Number(memory['mensagens'])).toBeGreaterThan(0);
      expect(report.agents).toBe(32);
      expect(windows.every((x) => (x.jelly ?? 0) > 0 && x.running === 32)).toBe(true);
      expect(windows.every((x) => x.killedAtMax! <= 14)).toBe(true);
      expect(report.afterStop).toEqual({ lockOwners: 0, claimed: 0, tiles: 0, liveReservations: 0 });
    },
    3_600_000,
  );
