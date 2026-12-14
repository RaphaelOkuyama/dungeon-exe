import { runInNewContext } from 'node:vm';
import { expect, it } from 'vitest';
import { TECHS, World } from '@dungeon/engine';
import { Session } from './session';

const samples = [
  'print(0 == false, 0 === false, Boolean([]), Boolean({}), null == undefined, null === undefined);',
  'print(2 + 3 * 4, 2 ** 3 ** 2, -5 % 2, 1 / -0, Number.isNaN(0 / 0), Infinity > 42);',
  'print(typeof missing, typeof []); var v; print(typeof v); { let v = 8; print(v); } print(v);',
  'function f() { print(x); if (true) { var x = 4; } print(x); } f(); print(typeof x);',
  'print(twice(3)); function twice(x) { return x * 2; }',
  'function factory(n) { let x = n; return () => ++x; } const a = factory(0); const b = factory(8); print(a(), b(), a());',
  'const tasks = []; for (let i = 0; i < 4; i++) tasks.push(() => i); print(tasks.map(f => f()).join("|"));',
  'function factorial(n) { return n <= 1 ? 1 : n * factorial(n - 1); } print(factorial(6));',
  'const x = [4, 1, 11, 2]; print(x.slice(1, -1).join("|"), x.sort().join("|"), x.sort((a,b) => a-b).join("|"));',
  'const x = [1,,3]; print(1 in x, x.includes(undefined), x.indexOf(undefined), x.map(a => a*2).join("|"));',
  'const x = [1,2,3]; print(x.splice(1, 1, 7, 9).join("|"), x.concat([4], 5).join("|"), x.join("|"));',
  'const x = {b:1, 10:0, 2:3, a:undefined}; x["c"] = 4; print(Object.keys(x).join("|"), Object.hasOwn(x,"a"), Object.hasOwn(x,"d"));',
  'const a = {}; const b = {}; const m = new Map([[a,1],[b,2],[NaN,3],[0,4],["0",5]]); print(m.get(b), m.get(NaN), m.get(-0), m.get("0"));',
  'const s = new Set([3,NaN,3,0,-0]); s.delete(3); s.add(3); print(s.size, Array.from(s).join("|"));',
  'const m = new Map([[1,2],[3,4]]); const k = m.keys(); print(k.next().value, Array.from(k).join("|"), k.next().done);',
  'let s = ""; for (const x of "a😀b") s += x + ":"; print("😀".length, s, `valor ${2+3}`);',
  'let n = 0; do { n++; } while (n < 3); switch(n) { case 3: n += 2; default: n++; } print(n);',
  'try { print(typeof value); let value = 2; } catch (e) { print(e.name); } finally { print("fim"); }',
  'try { const x = 1; x += 3; } catch(e) { print(e.name); }',
  'function f() { try { throw new Error("rastro"); } catch (e) { return e.message; } finally { print("fim"); } } print(f());',
  'const a = [1, 2, 3]; print(a.reduce((sum, v) => sum + v, 0), a.find(x => x > 1), a.filter(x => x < 3).join("|"));',
  'function g() { try { throw new Error("x"); } finally { return 2; } } function h() { for (;;) { try { return 1; } finally { break; } } return 3; } print(g(), h());',
  'let side = 0; false && (side += 1); true || (side += 2); null ?? (side += 8); print(side);',
  // 14.1 conclusão: sombreamento, argumentos, identidade, mutação compartilhada, callbacks, exceções e retornos.
  'const x = 1; { const x = 2; { let x = 3; print(x); } print(x); } print(x); function f(x) { { const x = 9; } return x; } print(f(4));',
  'function f(a, b, c) { return [a, b, c === undefined, typeof c].join("|"); } print(f(1), f(1, 2, 3, 4), f());',
  'const a = [1]; const b = [1]; const c = a; print(a === b, a === c, [a, b].indexOf(b), [a, b].includes(c), new Set([a, a, b]).size);',
  'const shared = { n: 0, xs: [] }; const alias = shared; function bump(o) { o.n++; o.xs.push(o.n); } bump(shared); bump(alias); print(shared.n, alias.xs.join("|"), shared === alias);',
  'const m = new Map(); const k = [0]; m.set(k, 1); k.push(2); print(m.get(k), m.has([0, 2]), [NaN].includes(NaN), [NaN].indexOf(NaN), [-0].includes(0));',
  'const o = {}; o[1] = "a"; o["01"] = "b"; o[1.5] = "c"; o[-1] = "d"; print(Object.keys(o).join("|"), o["1"], o[1.5]);',
  'const xs = ["b", "a", "B", "10", "9", 3, 20, 100]; print(xs.slice().sort().join("|"), [3, 1, 2].sort((a, b) => b - a).join("|"), [[2,"x"],[1,"y"],[2,"z"]].sort((a, b) => a[0] - b[0]).map(p => p[1]).join(""));',
  'const log = []; [3, 1, 2].forEach((v, i, arr) => log.push(v + ":" + i + ":" + arr.length)); print(log.join("|"), [1,2,3].map((v, i) => v * i).join("|"), [1,2,3,4].every(v => v < 5), [1,2].some(v => v > 1));',
  'let n = 0; const fs = []; for (let i = 0; i < 3; i++) { fs.push(() => i + n); } n = 10; print(fs.map(f => f()).join("|")); let j = 0; const gs = []; while (j < 3) { const k = j; gs.push(() => k); j++; } print(gs.map(g => g()).join("|"));',
  'print("ação".length, "ação".toUpperCase(), "😀x".charCodeAt(0), "a😀b".split("").length, Array.from("a😀b").length, "abc".slice(-2), "  x ".trim() + "|");',
  'function f(n) { try { if (n > 0) throw new RangeError("r" + n); return "ok"; } catch (e) { return e.name + ":" + e.message; } finally { print("fim" + n); } } print(f(0), f(2));',
  'const order = []; function g() { try { order.push("try"); return order.push("ret"); } finally { order.push("finally"); } } print(g(), order.join(">"));',
  'function find(xs, t) { for (const x of xs) { if (x === t) return "achou"; } return "não"; } function first(xs) { for (let i = 0; i < xs.length; i++) { if (xs[i] > 1) { return i; } } } print(find([1, 2], 2), find([], 1), first([1, 5, 9]), first([0]));',
  'try { undefined.x; } catch (e) { print(e.name); } try { const q = null; q(); } catch (e) { print(e.name); } try { missingName; } catch (e) { print(e.name); } try { throw 7; } catch (e) { print(typeof e, e); }',
  'print(1 / +false === Number.POSITIVE_INFINITY, Number.NaN == Number.NaN, Number.NEGATIVE_INFINITY * Number.MIN_VALUE, Number.EPSILON, Number.MAX_SAFE_INTEGER);',
  'const bad = 42; for (const f of [() => new Map().forEach(bad), () => new Set().forEach(bad), () => Array.from([], bad)]) { try { f(); } catch (e) { print(e.name); } }',
  'const keys = [1]; try { for (let keys of keys) print(keys); } catch(e) { print(e.name); } try { for (const keys in keys) print(keys); } catch(e) { print(e.name); }',
  'let result; for (let i = 0, inHead = () => i; i < 1; i++) { i = 3; result = inHead; } print(result());',
  'const iter = new Set([1,2,3]).values(); const [one] = iter; const [] = iter; const [,three] = iter; print(one, three, iter.next().done); try { const [] = false; } catch(e) { print(e.name); }',
  'print(Number === Number, Math === Math, Object.keys === Object.keys, [].map === [1].map, new Set().keys === new Set().values); const a = [1], b = [2]; b.add = a.push; b.add(3); print(a.length, b.length); const f = a.push; try { f(9); } catch(e) { print(e.name); }',
  'const m = new Map(); const s = new Set(); print(m.add, s.get, s.set); const f = m.get; try { f(1); } catch(e) { print(e.name); } const values = [1,2].map(Math.abs); print(values.join());',
];

it.each(samples)('repete o perfil estrito do Node: %s', (source) => {
  const expected: string[] = [];
  runInNewContext(
    '"use strict";\n' + source,
    { print: (...args: unknown[]) => expected.push(args.map(String).join(' ')) },
    { timeout: 300 },
  );
  const world = World.create(7).state;
  world.techs = TECHS.map((technology) => technology.id);
  const session = new Session(world, 7, 'javascript');
  session.runCode(source);
  session.advance(5000);
  const snapshot = session.snapshot();
  expect(snapshot.diagnostics).toEqual([]);
  expect(snapshot.runState).toBe('COMPLETED');
  expect(snapshot.logs.filter((log) => log.kind === 'print').map((log) => log.text)).toEqual(expected);
});

it.each([
  ['DOM', 'document.body;', 'runtime'],
  ['Node', 'process.env;', 'runtime'],
  ['rede', 'fetch("local");', 'runtime'],
  ['relógio do host', 'Date.now();', 'runtime'],
  ['execução irrestrita', 'eval("0");', 'runtime'],
  ['transporte cíclico', 'const data=[]; data.push(data); shared_set("ciclo", data);', 'action'],
  ['propriedade privilegiada', 'const data={}; data["constructor"];', 'runtime'],
  ['módulo', 'import("host");', 'unsupported'],
  ['async', 'async function run() {}', 'unsupported'],
  ['construtor por chave calculada', 'const k = "con" + "structor"; const f = [][k]; f("x");', 'runtime'],
  [
    'construtor de função por chave calculada',
    'const k = ["const", "ructor"].join(""); (() => 0)[k]("return 1")();',
    'runtime',
  ],
  ['protótipo montado em texto', 'const o = {}; o["__pro" + "to__"] = { hacked: true };', 'runtime'],
  ['poluição de protótipo de Array', 'const k = "proto" + "type"; Array[k].x = 1;', 'runtime'],
  ['Object fora da biblioteca', 'Object.getPrototypeOf([]);', 'runtime'],
  ['escape por this global', 'function f() { return this; } f();', 'unsupported'],
  ['Function como valor', 'const F = [].map.call; F();', 'runtime'],
  ['recursão sem fim', 'function f(n) { return f(n + 1); } f(0);', 'runtime'],
  ['parâmetro padrão e rest', 'function f(a = 5, ...rest) { return a; } f();', 'unsupported'],
  ['rótulo', 'outer: for (;;) { break outer; }', 'unsupported'],
  ['quantidade impossível', 'wait(1 / 0);', 'action'],
  ['array excessivo', 'const a=[]; a.length = 999999999;', 'runtime'],
  [
    'limite capturado por finally',
    'function f() { try { const a = []; for (;;) a.push([1,2,3,4,5,6,7,8]); } finally { return 0; } } f();',
    'runtime',
  ],
])('recusa %s antes de alterar uma campanha', (_name, source, kind) => {
  const world = World.create(7).state;
  world.techs = TECHS.map((tech) => tech.id);
  const session = new Session(world, 7, 'javascript');
  session.runCode(source);
  session.advance(5000);
  expect(session.diagnostics[0]).toMatchObject({ kind });
  expect(session.world.state.coins).toBe(0);
  expect(session.world.state.introDone).toBe(false);
});
