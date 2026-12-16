import { describe, expect, it } from 'vitest';
import { FULL_RUST_CONTEXT, runRust } from './harness';
import { rustRuntime } from './runtime';

describe('Semântica, ownership, borrowing, lifetimes e Drop em Rust', () => {
  it('permite tipos Copy após atribuição e recusa use-after-move em String/Vec', () => {
    const ok = runRust(`
      fn main() {
        let a = 10;
        let b = a;
        println!("{} {}", a, b);
      }
    `);
    expect(ok.error).toBeNull();
    expect(ok.out).toBe('10 10');

    const moved = runRust(`
      fn main() {
        let s = String::from("runa");
        let t = s;
        println!("{}", s);
        println!("{}", t);
      }
    `);
    expect(moved.error).toMatch(/use-after-move|movida/i);

    const movedVec = runRust(`
      fn consume(v: Vec<i32>) { println!("{}", v.len()); }
      fn main() {
        let v = vec![1, 2, 3];
        consume(v);
        println!("{}", v.len());
      }
    `);
    expect(movedVec.error).toMatch(/use-after-move|movida/i);
  });

  it('valida mutabilidade, empréstimos compartilhados, exclusividade de &mut e NLL', () => {
    // Imutável não pode ser reatribuído
    const immut = runRust(`
      fn main() {
        let x = 5;
        x = 6;
      }
    `);
    expect(immut.error).toMatch(/imutável|let mut/i);

    // Múltiplos &T simultâneos OK
    const shared = runRust(`
      fn main() {
        let s = String::from("espada");
        let r1 = &s;
        let r2 = &s;
        println!("{} {}", r1, r2);
      }
    `);
    expect(shared.error).toBeNull();
    expect(shared.out).toBe('espada espada');

    // NLL: &s termina antes de &mut s
    const nll = runRust(`
      fn main() {
        let mut s = String::from("runa");
        let r = &s;
        println!("{}", r);
        let m = &mut s;
        m.push_str("!");
        println!("{}", m);
      }
    `);
    expect(nll.error).toBeNull();
    expect(nll.out).toBe('runa\nruna!');

    // Conflito &s e &mut s ativos simultaneamente
    const conflict = runRust(`
      fn main() {
        let mut s = String::from("runa");
        let r = &s;
        let m = &mut s;
        println!("{} {}", r, m);
      }
    `);
    expect(conflict.error).toMatch(/emprestada como imutável|mutável/i);

    // Dois &mut simultâneos
    const doubleMut = runRust(`
      fn main() {
        let mut x = 10;
        let a = &mut x;
        let b = &mut x;
        *a += 1;
        *b += 1;
      }
    `);
    expect(doubleMut.error).toMatch(/mutável mais de uma vez/i);

    // Mutação durante empréstimo
    const mutWhileBorrowed = runRust(`
      fn main() {
        let mut x = 10;
        let r = &x;
        x = 20;
        println!("{}", r);
      }
    `);
    expect(mutWhileBorrowed.error).toMatch(/emprestada/i);

    // Move dentro de laço
    const moveInLoop = runRust(`
      fn take(s: String) { println!("{}", s); }
      fn main() {
        let s = String::from("x");
        for _ in 0..2 {
          take(s);
        }
      }
    `);
    expect(moveInLoop.error).toMatch(/movido dentro do laço|Copy/i);
  });

  it('valida lifetimes e impede referências pendentes (dangling)', () => {
    const validLifetime = runRust(`
      fn maior<'a>(a: &'a str, b: &'a str) -> &'a str {
        if a.len() >= b.len() { a } else { b }
      }
      fn main() {
        let x = String::from("cavaleiro");
        let y = String::from("runa");
        println!("{}", maior(&x, &y));
      }
    `);
    expect(validLifetime.error).toBeNull();
    expect(validLifetime.out).toBe('cavaleiro');

    const dangling = runRust(`
      fn invalido() -> &String {
        let local = String::from("temp");
        &local
      }
      fn main() {
        let _ = invalido();
      }
    `);
    expect(dangling.error).toMatch(/dangling|pendente/i);

    const outlive = runRust(`
      fn main() {
        let r: &i32;
        {
          let interno = 42;
          r = &interno;
        }
        println!("{}", r);
      }
    `);
    expect(outlive.error).toMatch(/Tempo de vida insuficiente|não vive o suficiente/i);
  });

  it('executa Drop em ordem LIFO determinística, em return antecipado e drop explícito', () => {
    const r = runRust(`
      struct Guarda { nome: String }
      impl Drop for Guarda {
        fn drop(&mut self) {
          println!("drop {}", self.nome);
        }
      }
      fn cedo() {
        let _a = Guarda { nome: String::from("A") };
        let _b = Guarda { nome: String::from("B") };
        return;
      }
      fn main() {
        let g1 = Guarda { nome: String::from("1") };
        {
          let g2 = Guarda { nome: String::from("2") };
          let g3 = Guarda { nome: String::from("3") };
          drop(g2);
          println!("meio {}", g3.nome);
        }
        cedo();
        println!("fim {}", g1.nome);
      }
    `);
    expect(r.error).toBeNull();
    expect(r.lines).toEqual(['drop 2', 'meio 3', 'drop 3', 'drop B', 'drop A', 'fim 1', 'drop 1']);
  });

  it('suporta structs, enums, traits, generics com bounds, pattern matching, Option/Result/? e iteradores', () => {
    const r = runRust(`
      #[derive(Copy, Clone)]
      struct Ponto { x: i32, y: i32 }

      trait Norma {
        fn norma(&self) -> i32;
      }
      impl Norma for Ponto {
        fn norma(&self) -> i32 {
          self.x.abs() + self.y.abs()
        }
      }
      fn dobrar_norma<T: Norma>(item: &T) -> i32 {
        item.norma() * 2
      }
      enum Acao {
        Mover(i32, i32),
        Curar { quantidade: i32 },
        Esperar,
      }
      fn dividir(a: i32, b: i32) -> Result<i32, String> {
        if b == 0 { return Err(String::from("zero")); }
        Ok(a / b)
      }
      fn pipeline(a: i32, b: i32) -> Result<i32, String> {
        let q = dividir(a, b)?;
        Ok(q + 10)
      }
      fn main() {
        let p = Ponto { x: -3, y: 4 };
        let p2 = p; // Copy!
        println!("{} {}", p.norma(), dobrar_norma(&p2));

        let acoes = vec![Acao::Mover(1, 2), Acao::Curar { quantidade: 15 }, Acao::Esperar];
        let mut total = 0;
        for a in acoes {
          total += match a {
            Acao::Mover(dx, dy) => dx + dy,
            Acao::Curar { quantidade } if quantidade > 10 => quantidade,
            Acao::Curar { .. } => 1,
            Acao::Esperar => 0,
          };
        }
        println!("{}", total);

        let soma: i32 = (1..=6).filter(|x| x % 2 == 0).map(|x| x * x).sum();
        println!("{}", soma);

        println!("{} {}", pipeline(20, 4).unwrap(), pipeline(20, 0).is_err());
      }
    `);
    expect(r.error).toBeNull();
    expect(r.lines).toEqual(['7 14', '18', '56', '15 true']);
  });

  it('recusa trait bound não satisfeito', () => {
    const bad = runRust(`
      trait Runico { fn poder(&self) -> i32; }
      struct Pedra { v: i32 }
      fn usar<T: Runico>(x: &T) -> i32 { x.poder() }
      fn main() {
        let p = Pedra { v: 1 };
        println!("{}", usar(&p));
      }
    `);
    expect(bad.error).toMatch(/não implementa o trait 'Runico'/i);
  });

  it('recusa unsafe, ponteiros brutos, async e bibliotecas de host com unsupported', () => {
    for (const code of [
      'fn main() { unsafe { let x = 1; println!("{}", x); } }',
      'unsafe fn f() {} fn main() {}',
      'async fn f() {} fn main() {}',
      'use std::fs; fn main() {}',
      'use std::thread; fn main() {}',
      'fn main() { let _p: *const i32 = 0; }',
    ]) {
      const prep = rustRuntime.prepare({ language: 'rust', code }, FULL_RUST_CONTEXT);
      expect(prep.ok, code).toBe(false);
      if (!prep.ok) expect(prep.diagnostics[0]!.kind, code).toBe('unsupported');
    }
  });

  it('respeita cancelamento, limite de recursão e Watch/depurador', () => {
    const prep = rustRuntime.prepare(
      {
        language: 'rust',
        code: `
          fn main() {
            let mut x = 1;
            while x < 1000 {
              x += 1;
            }
          }
        `,
      },
      FULL_RUST_CONTEXT,
    );
    expect(prep.ok).toBe(true);
    if (!prep.ok) return;
    const exec = rustRuntime.createExecution(prep.program, {
      costs: {
        condition: 0,
        iteration: 0,
        assign: 0,
        op: 0,
        call: 0,
        return: 0,
        statement: 0,
        collectionOp: 0,
        print: 0,
      },
      isCallable: () => true,
      constant: () => undefined,
      attr: () => undefined,
      call: () => ({ value: null, ticks: 1 }),
      print: () => {},
    });
    const watch = rustRuntime.parseWatch('x + 10');
    const obs = rustRuntime.observe(exec, { attr: () => undefined });
    exec.setProbe({ before: (line) => line === 5 });
    let paused = false;
    for (let i = 0; i < 20; i++) {
      const s = exec.next();
      if (!s.done && s.value.pause) {
        paused = true;
        expect(obs.evaluate(watch).text).toBe('11');
        break;
      }
    }
    expect(paused).toBe(true);
    exec.cancel();
    expect(() => exec.next()).toThrow(/cancelada/i);

    // Recursão bloqueada sem tech recursion
    const rec = runRust(
      'fn f(n: i32) -> i32 { if n <= 0 { 0 } else { f(n - 1) } } fn main() { println!("{}", f(3)); }',
      FULL_RUST_CONTEXT,
      10_000,
      { recursion: () => false },
    );
    expect(rec.kind).toBe('locked');
  });
});
