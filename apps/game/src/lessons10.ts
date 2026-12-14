import type { Lesson } from './lessons';

/** Ferramentas de desenvolvimento: o exemplo roda na campanha; os erros comuns falham de verdade. */
export const LESSONS_10: Lesson[] = [
  {
    id: 'debugger',
    title: 'Depurador',
    what: [
      'Um breakpoint para o script ANTES da linha marcada, sem gastar ticks e sem executar a linha.',
      'Entrar avança uma instrução (entrando em funções). Pular executa a chamada inteira. Sair termina a função atual.',
      'Breakpoints valem para a versão do código que está rodando: editar o código exige executar de novo.',
    ],
    why: 'Ver o estado real das variáveis no momento exato em que algo dá errado.',
    syntax: 'Clique na margem esquerda do editor para marcar a linha.',
    params: 'Condição opcional (somente leitura), por exemplo: vida < 30',
    returns: 'Nada: o depurador só observa e controla a execução, nunca muda o mundo.',
    example: 'def ciclo():\n    alvo = 1\n    attack()\n    collect()\nciclo()',
    inGame: 'Marque a linha do attack(), execute e observe alvo no painel Depurar; use Entrar para seguir.',
    realWorld: 'Depuradores de IDEs reais usam as mesmas ideias: breakpoint, passo e pilha de chamadas.',
    mistakes: [
      {
        code: 'ciclo()\ndef ciclo():\n    attack()',
        why: 'Chamar a função antes de defini-la: o depurador mostra que a linha 1 roda antes do def.',
      },
    ],
    relations: ['functions', 'profiler', 'laboratory'],
    exercise: 'Coloque um breakpoint condicional que pare só quando uma variável passar de 10.',
  },
  {
    id: 'profiler',
    title: 'Profiler',
    what: [
      'Conta, por linha e por função, as instruções e os ticks: cálculo (1 tick por comando) e ação (o custo da API).',
      'Tempo inclusivo conta a função e o que ela chama; exclusivo conta só o corpo dela.',
      'Esperas (wait, mensagens, travas) aparecem separadas do trabalho.',
    ],
    why: 'Descobrir onde o script gasta tempo antes de otimizar.',
    syntax: 'Ligue o profiler no painel Depurar e execute.',
    params: 'Nenhum.',
    returns: 'Tabelas por linha, função e chamada da API; as linhas quentes ficam destacadas no editor.',
    example: 'for i in range(5):\n    attack()\n    collect()',
    inGame: 'Compare o custo do laço com o custo de um attack(): ação costuma pesar mais que cálculo.',
    realWorld: 'Profilers medem antes de otimizar: intuição sobre gargalos costuma errar.',
    mistakes: [
      {
        code: 'for i in range(5)\n    attack()',
        why: 'Falta o dois-pontos: o profiler só mede código que roda.',
      },
    ],
    relations: ['debugger', 'time_sense'],
    exercise: 'Ache a linha mais cara do seu script de produção e reduza o custo dela.',
  },
  {
    id: 'laboratory',
    title: 'Laboratório',
    what: [
      'Mundos de teste isolados: nada do que acontece lá volta para a campanha.',
      'Funções test_* viram testes unitários com assert_equal, assert_true e similares.',
      'Comparações rodam versões do código nas mesmas sementes; replays reproduzem uma execução exata.',
    ],
    why: 'Experimentar e provar que uma mudança melhora o resultado sem arriscar a campanha.',
    syntax: 'def test_dano():\n    assert_equal(dano(20, 5), 15)',
    params: 'assert_equal(obtido, esperado), assert_true(valor), lab_param("n"), trace_value(nome, valor)',
    returns: 'PASSED, FAILED, ERROR, TIMEOUT ou CANCELLED por teste.',
    example: 'def golpes():\n    return 3\nn = golpes()',
    inGame:
      'Escreva test_ para as funções do seu script e rode-os no Laboratório antes de executar na campanha.',
    realWorld:
      'Testes automatizados e benchmarks reproduzíveis são parte do trabalho de qualquer programador.',
    mistakes: [{ code: 'lab_param("n")', why: 'lab_param só funciona dentro do Laboratório.' }],
    relations: ['debugger', 'returns'],
    exercise: 'Escreva um teste que falhe, corrija a função e veja o teste passar.',
  },
];
