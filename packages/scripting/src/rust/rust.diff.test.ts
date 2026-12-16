import { describe, expect, it } from 'vitest';
import { FULL_RUST_CONTEXT, runRust } from './harness';
import { rustRuntime } from './runtime';

type NodeApis = {
  'node:child_process': {
    spawnSync(
      file: string,
      args: string[],
      options?: { cwd?: string; encoding?: 'utf8'; timeout?: number },
    ): { status: number | null; stdout: string; stderr: string };
  };
  'node:fs': {
    mkdtempSync(prefix: string): string;
    writeFileSync(file: string, data: string): void;
    rmSync(path: string, options: { recursive: boolean; force: boolean }): void;
  };
  'node:os': { tmpdir(): string };
};
const node = <K extends keyof NodeApis>(name: K) =>
  (process as unknown as { getBuiltinModule(name: K): NodeApis[K] }).getBuiltinModule(name);

function findRustc(): string | null {
  const bin = process.env['RUSTC_BIN'] || 'rustc';
  const r = node('node:child_process').spawnSync(bin, ['--version'], { encoding: 'utf8', timeout: 5_000 });
  return r.status === 0 ? bin : null;
}

const RUSTC = findRustc();

function runWithRustc(code: string): string {
  const fs = node('node:fs');
  const cp = node('node:child_process');
  const dir = fs.mkdtempSync(`${node('node:os').tmpdir()}/dungeon-rust-`);
  try {
    const src = `${dir}/main.rs`;
    const exe = `${dir}/main.exe`;
    fs.writeFileSync(src, code);
    const comp = cp.spawnSync(RUSTC!, ['--edition', '2021', '-A', 'warnings', src, '-o', exe], {
      cwd: dir,
      encoding: 'utf8',
      timeout: 30_000,
    });
    if (comp.status !== 0) throw new Error(`rustc falhou: ${comp.stderr}`);
    const run = cp.spawnSync(exe, [], { cwd: dir, encoding: 'utf8', timeout: 10_000 });
    return (run.stdout ?? '').replace(/\r\n/g, '\n').trimEnd();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

export const RUST_CASES: [string, string, string][] = [
  [
    'aritmetica e controle',
    `fn main() {
    let mut s = 0;
    for i in 1..=10 {
        if i % 2 == 0 { s += i * 2; } else { s += i; }
    }
    println!("{}", s);
}`,
    '85',
  ],
  [
    'recursao fibonacci',
    `fn fib(n: i32) -> i32 {
    if n <= 1 { return n; }
    fib(n - 1) + fib(n - 2)
}
fn main() {
    println!("{} {}", fib(0), fib(10));
}`,
    '0 55',
  ],
  [
    'ownership clone e borrowing',
    `fn tamanho(s: &String) -> usize { s.len() }
fn acrescentar(s: &mut String, extra: &str) { s.push_str(extra); }
fn main() {
    let mut s = String::from("runa");
    let n = tamanho(&s);
    acrescentar(&mut s, "-7");
    let c = s.clone();
    println!("{} {} {}", n, s, c);
}`,
    '4 runa-7 runa-7',
  ],
  [
    'lifetimes em funcao',
    `fn maior<'a>(a: &'a str, b: &'a str) -> &'a str {
    if a.len() >= b.len() { a } else { b }
}
fn main() {
    let a = String::from("escudo");
    let b = String::from("espada-longa");
    println!("{}", maior(&a, &b));
}`,
    'espada-longa',
  ],
  [
    'structs traits e generics',
    `trait Pontuar {
    fn pontos(&self) -> i32;
}
struct Cavaleiro { nivel: i32, runas: i32 }
impl Pontuar for Cavaleiro {
    fn pontos(&self) -> i32 { self.nivel * 10 + self.runas }
}
fn triplo<T: Pontuar>(x: &T) -> i32 { x.pontos() * 3 }
fn main() {
    let c = Cavaleiro { nivel: 4, runas: 7 };
    println!("{} {}", c.pontos(), triplo(&c));
}`,
    '47 141',
  ],
  [
    'enums e pattern matching',
    `enum Evento {
    Dano(i32),
    Cura { valor: i32 },
    Nada,
}
fn aplicar(hp: i32, e: Evento) -> i32 {
    match e {
        Evento::Dano(d) => hp - d,
        Evento::Cura { valor } if valor > 0 => hp + valor,
        Evento::Cura { .. } | Evento::Nada => hp,
    }
}
fn main() {
    let mut hp = 50;
    hp = aplicar(hp, Evento::Dano(12));
    hp = aplicar(hp, Evento::Cura { valor: 7 });
    hp = aplicar(hp, Evento::Nada);
    println!("{}", hp);
}`,
    '45',
  ],
  [
    'option result e operador ?',
    `fn seguro(a: i32, b: i32) -> Result<i32, String> {
    if b == 0 { return Err(String::from("div0")); }
    Ok(a / b)
}
fn calc(x: i32, y: i32) -> Result<i32, String> {
    let r = seguro(x, y)?;
    Ok(r * 3)
}
fn main() {
    println!("{} {}", calc(15, 3).unwrap_or(-1), calc(15, 0).unwrap_or(-1));
}`,
    '15 -1',
  ],
  [
    'vec slices sort e iteradores',
    `fn main() {
    let mut v = vec![5, 1, 4, 2, 3];
    v.sort();
    let meio = &v[1..4];
    let soma: i32 = meio.iter().copied().filter(|x| *x >= 3).map(|x| x * 10).sum();
    println!("{} {}", meio.len(), soma);
}`,
    '3 70',
  ],
  [
    'btreemap e btreeset ordenados',
    `use std::collections::{BTreeMap, BTreeSet};
fn main() {
    let mut m: BTreeMap<i32, i32> = BTreeMap::new();
    m.insert(3, 30);
    m.insert(1, 10);
    m.insert(2, 20);
    let mut s: BTreeSet<i32> = BTreeSet::new();
    s.insert(5);
    s.insert(2);
    s.insert(5);
    println!("{} {} {}", m.len(), m.get(&2).unwrap(), s.len());
}`,
    '3 20 2',
  ],
  [
    'drop deterministico LIFO',
    `struct Recurso { id: i32 }
impl Drop for Recurso {
    fn drop(&mut self) {
        println!("drop {}", self.id);
    }
}
fn main() {
    let _a = Recurso { id: 1 };
    let _b = Recurso { id: 2 };
    let c = Recurso { id: 3 };
    drop(c);
    println!("fim");
}`,
    'drop 3\nfim\ndrop 2\ndrop 1',
  ],
  [
    'box e closures',
    `fn main() {
    let b = Box::new(21);
    let fator = 2;
    let mul = |x: i32| x * fator;
    println!("{}", mul(*b));
}`,
    '42',
  ],
  [
    'modulo inline e use',
    `mod runas {
    pub fn somar(a: i32, b: i32) -> i32 { a + b }
}
fn main() {
    println!("{}", runas::somar(19, 23));
}`,
    '42',
  ],
];

export const RUST_OUTSIDE: [string, string][] = [
  ['unsafe block', 'fn main() { unsafe { let x = 1; println!("{}", x); } }'],
  ['unsafe fn', 'unsafe fn f() {} fn main() {}'],
  ['raw pointer', 'fn main() { let _p: *const i32 = 0; }'],
  ['extern block', 'extern "C" { fn f(); } fn main() {}'],
  ['union', 'union U { a: i32, b: f32 } fn main() {}'],
  ['static mut', 'static mut X: i32 = 0; fn main() {}'],
  ['async fn', 'async fn f() {} fn main() {}'],
  ['macro_rules', 'macro_rules! m { () => {}; } fn main() {}'],
  ['dyn Trait', 'trait T {} fn f(_x: &dyn T) {} fn main() {}'],
  ['impl Trait return', 'trait T {} fn f() -> impl T { todo!() } fn main() {}'],
  ['std::thread', 'use std::thread; fn main() {}'],
  ['std::fs', 'use std::fs; fn main() {}'],
  ['std::net', 'use std::net::TcpStream; fn main() {}'],
  ['std::process', 'use std::process; fn main() {}'],
  ['std::time', 'use std::time::Instant; fn main() {}'],
  ['Rc', 'use std::rc::Rc; fn main() {}'],
  ['Arc', 'use std::sync::Arc; fn main() {}'],
  ['#[no_mangle]', '#[no_mangle] fn main() {}'],
];

describe('Conformidade e oráculo rustc', () => {
  it.each(RUST_CASES)(
    '%s coincide com a saída esperada (e rustc quando presente)',
    (_name, code, expected) => {
      const vm = runRust(code, FULL_RUST_CONTEXT, 200_000);
      expect(vm.error).toBeNull();
      expect(vm.out).toBe(expected);
      if (RUSTC) {
        expect(runWithRustc(code)).toBe(vm.out);
      }
    },
  );

  it.each(RUST_OUTSIDE)('recusa %s com unsupported', (_name, code) => {
    const prep = rustRuntime.prepare({ language: 'rust', code }, FULL_RUST_CONTEXT);
    expect(prep.ok).toBe(false);
    if (!prep.ok) expect(prep.diagnostics[0]!.kind).toBe('unsupported');
  });
});
