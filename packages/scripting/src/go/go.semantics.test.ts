import { expect, it } from 'vitest';
import { runGo } from './harness';

const cases: [string, string, string][] = [
  [
    'closures',
    `package main
import "fmt"
func counter() func() int { n := 0; return func() int { n++; return n } }
func main() {
  c := counter(); c(); c()
  fmt.Println(c())
  var fs []func() int
  for i := 0; i < 3; i++ { fs = append(fs, func() int { return i }) }
  for _, f := range fs { fmt.Print(f(), " ") }
  fmt.Println()
}`,
    '3\n0 1 2 ',
  ],
  [
    'defer',
    `package main
import "fmt"
func f() (r int) { defer func() { r *= 2 }(); for i := 0; i < 3; i++ { defer fmt.Print(i, " ") }; return 5 }
func main() { fmt.Println(f()) }`,
    '2 1 0 10',
  ],
  [
    'arrays',
    `package main
import "fmt"
type P struct{ X int }
func main() {
  a := [3]int{1, 2, 3}; b := a; b[0] = 9
  fmt.Println(a, b, a == [3]int{1, 2, 3})
  ps := []P{{1}, {2}}
  p := &ps[1]; p.X = 7
  for _, q := range ps { q.X = 100 }
  fmt.Println(ps)
  m := map[string]*P{"a": {1}}
  m["a"].X++
  fmt.Println(m["a"].X, len(m))
  s := []int{1,2,3,4,5}
  t := s[1:3]; t = append(t, 99)
  fmt.Println(s, t, len(t), cap(t))
}`,
    '[1 2 3] [9 2 3] true\n[{1} {7}]\n2 1\n[1 2 3 99 5] [2 3 99] 3 4',
  ],
  [
    'iface',
    `package main
import ("fmt"; "errors"; "strings"; "sort"; "strconv")
type Animal interface { Sound() string }
type Dog struct{ name string }
func (d Dog) Sound() string { return d.name + " au" }
type Level int
func (l Level) String() string { return "L" + strconv.Itoa(int(l)) }
var ErrX = errors.New("x")
type MyErr struct{ code int }
func (e *MyErr) Error() string { return fmt.Sprintf("code %d", e.code) }
func find(n int) error { if n < 0 { return &MyErr{n} }; if n == 0 { return fmt.Errorf("envolve: %w", ErrX) }; return nil }
func sum(xs ...int) int { t := 0; for _, x := range xs { t += x }; return t }
func main() {
  var a Animal = Dog{"rex"}
  fmt.Println(a.Sound(), Level(3))
  fmt.Printf("%v %d %s\\n", Level(2), Level(2), Level(4))
  err := find(0)
  fmt.Println(err, errors.Is(err, ErrX), find(1) == nil, find(-2))
  var sb strings.Builder
  for i := 0; i < 3; i++ { sb.WriteString(strconv.Itoa(i)) }
  fmt.Println(sb.String(), sum(), sum(1, 2, 3), sum([]int{4, 5}...))
  xs := []string{"pera", "uva", "abacaxi"}
  sort.Slice(xs, func(i, j int) bool { return len(xs[i]) < len(xs[j]) })
  fmt.Println(xs, strings.Join(xs, ","), strings.Repeat("ab", 3))
  n, e := strconv.Atoi("12a")
  fmt.Println(n, e)
}`,
    'rex au L3\nL2 2 L4\nenvolve: x true true code -2\n012 0 6 9\n[uva pera abacaxi] uva,pera,abacaxi ababab\n0 strconv.Atoi: parsing "12a": invalid syntax',
  ],
  [
    'labels',
    `package main
import "fmt"
func main() {
outer:
  for i := 0; i < 3; i++ {
    for j := 0; j < 3; j++ {
      if j == 2 { continue outer }
      if i == 2 { break outer }
      fmt.Print(i, j, ";")
    }
  }
  fmt.Println()
  switch { case true: fmt.Println("a"); break; default: }
  for i := range 3 { fmt.Print(i) }
  fmt.Println(min(3, 1, 2), max(2.5, 1))
}`,
    '0 0;0 1;1 0;1 1;\na\n0121 2.5',
  ],
  [
    'pingpong',
    `package main
import "fmt"
func main() {
  ping, pong := make(chan int), make(chan int)
  go func() { for v := range ping { pong <- v + 1 }; close(pong) }()
  for i := 0; i < 3; i++ { ping <- i * 10; fmt.Print(<-pong, " ") }
  close(ping)
  _, ok := <-pong
  fmt.Println(ok)
  results := make(chan string)
  for i := 0; i < 3; i++ { go func() { results <- fmt.Sprint("w", i) }() }
  for i := 0; i < 3; i++ { fmt.Print(<-results, " ") }
  fmt.Println()
}`,
    '1 11 21 false\nw0 w1 w2 ',
  ],
  [
    'panicmsg',
    `package main
type E struct{}
func (E) Error() string { return "boom" }
func main() { var e error = E{}; panic(e) }`,
    '',
  ],
  [
    'nilmap',
    `package main
func main() { var m map[string]int; m["a"] = 1 }`,
    '',
  ],
];

const failures: [string, string, string][] = [
  ['panicmsg', cases.find((c) => c[0] === 'panicmsg')![1], 'panic: boom'],
  ['nilmap', cases.find((c) => c[0] === 'nilmap')![1], 'panic: assignment to entry in nil map'],
  [
    'deadlock',
    'package main\nfunc main() { c := make(chan int); c <- 1 }',
    'fatal error: all goroutines are asleep - deadlock!',
  ],
  [
    'index',
    'package main\nimport "fmt"\nfunc main() { xs := []int{1}; i := 3; fmt.Println(xs[i]) }',
    'panic: runtime error: index out of range [3] with length 1',
  ],
];

it.each(cases.filter((c) => c[2]))('%s', (_name, code, expected) => {
  const r = runGo(code);
  expect(r.error).toBeNull();
  expect(r.out).toBe(expected);
});
it.each(failures)('erro %s', (_name, code, message) => {
  expect(runGo(code).error).toMatchObject({ kind: 'runtime', message });
});
it('recusa variável não usada e expressão de método', () => {
  expect(runGo('package main\nfunc main() { x := 1 }').error).toMatchObject({
    kind: 'syntax',
    message: 'x declarado e não usado.',
  });
  expect(
    runGo('package main\ntype D struct{}\nfunc (D) S() {}\nfunc main() { f := D.S; f(D{}) }').error?.kind,
  ).toBe('unsupported');
});
