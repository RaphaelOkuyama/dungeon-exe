import type { EducationCaseResult } from '@dungeon/engine';
import { LEGACY_LANGUAGE, type LanguageId } from '@dungeon/scripting';

const suggestions: readonly [RegExp, string][] = [
  [
    /recuo|indent|bloco|dois-pontos|esperava.*:/i,
    'Revise os dois-pontos e os recuos do bloco antes de executar o exemplo novamente.',
  ],
  [
    /não existe|não foi definida|nome desconhecido|atribua um valor/i,
    'Confira o nome escrito e a primeira linha que deveria defini-lo.',
  ],
  [
    /trancad|desbloque|bloquead|conhecimento/i,
    'Consulte os requisitos na Academia e verifique a disponibilidade da API no cenário.',
  ],
  [
    /divisão|divisor|por zero/i,
    'Verifique quais entradas tornam o divisor igual a zero e trate esse caso antes da divisão.',
  ],
  [
    /índice|fora da faixa|lista vazia/i,
    'Confira o tamanho da coleção antes de usar um índice ou remover um item.',
  ],
  [/tipo|inteiro|argumento|None/i, 'Confira a assinatura da função e o tipo dos valores que chegam a ela.'],
];

const javascriptSuggestions: readonly [RegExp, string][] = [
  [
    /ainda não foi inicializada|não está disponível para atribuição/i,
    'A variável foi usada antes da linha do let ou const (zona morta temporal). Mova a declaração para cima.',
  ],
  [
    /constante .* não pode ser alterada/i,
    'Use let para valores que mudam. const impede reatribuir a variável.',
  ],
  [/não está definido/i, 'Declare o nome com let, const ou function antes de usá-lo. Confira a grafia.'],
  [
    /valor ausente/i,
    'O valor é null ou undefined. Confira o retorno do sensor ou da função antes de ler uma propriedade.',
  ],
  [
    /não é uma função|Função indisponível|não existe no jogo/i,
    'Confira o nome da função e se ela recebe uma função como argumento.',
  ],
  [
    /recurs|profundidade|chamadas/i,
    'Verifique o caso base da função recursiva e se cada chamada diminui o problema.',
  ],
  [
    /bloquead|conhecimento|adquirida/i,
    'Consulte os requisitos na Academia e verifique a disponibilidade da API no cenário.',
  ],
  [/memória|Orçamento/i, 'Limite as coleções e closures mantidas durante a execução.'],
  [
    /NaN|Infinity|inteiro|inválid/i,
    'Confira as conversões: operações do jogo recusam NaN, Infinity e frações onde esperam inteiros.',
  ],
  [
    /iterável|espera uma função|Objeto esperado|tipo/i,
    'Confira o tipo dos valores: typeof ajuda a inspecionar.',
  ],
];

const javaSuggestions: readonly [RegExp, string][] = [
  [
    /conhecimento|está bloqueada/i,
    'Consulte os requisitos na Academia e verifique a disponibilidade da API no cenário.',
  ],
  [/^Importe /i, 'Acrescente o import no topo do arquivo. Coleções ficam em java.util.'],
  [
    /Não é possível atribuir|Conversão inválida|Literal fora do intervalo/i,
    'O tipo do valor não cabe no tipo declarado. Compare os dois e converta só quando a perda for aceitável.',
  ],
  [
    /Nenhuma assinatura|Chamada ambígua/i,
    'Confira quantos argumentos o método recebe e o tipo de cada um na assinatura do Grimório.',
  ],
  [
    /sem inicialização|caminho sem retorno/i,
    'Percorra cada desvio do código: todos precisam dar valor à variável ou devolver um resultado.',
  ],
  [
    /Instrução inacessível|corpo do laço é inacessível/i,
    'Um return, break ou laço infinito impede que essa linha rode.',
  ],
  [
    /NullPointerException| null\.$/i,
    'A referência é null. Confira o retorno do sensor antes de converter ou chamar um método.',
  ],
  [
    /IndexOutOfBoundsException/i,
    'Os índices vão de 0 até length - 1 ou size() - 1. Confira o limite do laço e as coleções vazias.',
  ],
  [/ClassCastException/i, 'Confirme a classe do objeto com instanceof antes do cast.'],
  [/ArithmeticException/i, 'Trate o divisor igual a zero antes da divisão inteira.'],
  [
    /ConcurrentModificationException/i,
    'A coleção mudou durante o for. Percorra uma cópia ou guarde as remoções para depois do laço.',
  ],
  [/Recursividade|profundidade/i, 'Verifique o caso base e se cada chamada diminui o problema.'],
  [/memória|limite|Limite/i, 'Reduza as coleções e os objetos mantidos durante a execução.'],
  [
    /desconhecid|indisponível|método de instância|método static/i,
    'Confira o nome, a classe dona do método e se ele pertence à classe ou a um objeto.',
  ],
  [/Esperava|Literal/i, 'Confira ponto e vírgula, chaves e parênteses perto da linha indicada.'],
];
const SUGGESTIONS: Partial<Record<LanguageId, readonly [RegExp, string][]>> = {
  python: suggestions,
  javascript: javascriptSuggestions,
  java: javaSuggestions,
  csharp: [
    [
      /cópia temporária/i,
      'Uma struct vinda de lista ou propriedade é uma cópia. Guarde numa variável, altere e devolva ao lugar de origem.',
    ],
    [
      /fora do perfil|fora deste perfil/i,
      'O recurso é C# válido, mas o jogo não o implementa. O Grimório mostra a forma disponível.',
    ],
    [
      /parâmetro out|exige variável, campo/i,
      'Com out, dê valor ao parâmetro antes de cada retorno. Com ref ou out, passe uma variável e repita a palavra na chamada.',
    ],
    [
      /lambda|delegate/i,
      'Compare os parâmetros e o retorno da lambda com o tipo Func, Action ou delegate declarado.',
    ],
    [
      /Nenhuma assinatura|ambígua/i,
      'Confira quantos argumentos o método recebe e o tipo de cada um na assinatura do Grimório.',
    ],
    [/KeyNotFoundException/, 'A chave não existe no Dictionary. Consulte com TryGetValue ou ContainsKey.'],
    [
      /IndexOutOfRangeException|ArgumentOutOfRangeException/,
      'Os índices vão de 0 até Length - 1 ou Count - 1. Confira o limite do laço e as coleções vazias.',
    ],
    [/InvalidCastException/, 'Confirme o tipo com is antes do cast. Um unboxing exige o tipo exato.'],
    [
      /mudou durante/i,
      'A coleção mudou durante o foreach. Percorra uma cópia ou guarde as mudanças para depois do laço.',
    ],
    [/DivideByZeroException/, 'Trate o divisor igual a zero antes da divisão inteira.'],
    [/profundidade|recurs/i, 'Verifique o caso base e se cada chamada diminui o problema.'],
    [
      /converter|tipo C#/i,
      'Confirme os tipos do parâmetro e da variável. Use conversão explícita apenas quando houver uma regra válida.',
    ],
    [
      /sem inicialização/i,
      'Atribua um valor antes de ler a variável e em todos os caminhos que chegam até a leitura.',
    ],
    [
      /nullable|NullReferenceException|referência.*ausente/i,
      'Teste HasValue ou compare com null antes de usar o valor.',
    ],
    [
      /não pode receber|privado|protegido|restrita/i,
      'Verifique se o membro está acessível e se admite escrita.',
    ],
    [/sem retorno/i, 'Revise os caminhos do método. Todos precisam retornar o tipo declarado.'],
    [/conhecimento|bloqueada/i, 'Abra a Árvore do Conhecimento para ver os pré-requisitos.'],
  ],
};
const COMPARISON: Partial<Record<LanguageId, string>> = {
  javascript:
    'Compare o retorno com a saída esperada. Prefira === a ==, que converte tipos (0 == false é true).',
  java: 'Compare o retorno com a saída esperada. Para textos e objetos use equals(): == compara referências. Divisão entre int descarta a fração.',
  csharp:
    'Compare o retorno com a saída esperada. Divisão entre inteiros trunca. Uma struct é copiada na atribuição, e referências dentro dela continuam apontando para o mesmo objeto.',
};

export function contextualTip(result?: EducationCaseResult, language: LanguageId = LEGACY_LANGUAGE): string {
  if (!result) return 'Execute um caso público e compare o resultado com o objetivo.';
  const specific = SUGGESTIONS[language]?.find(([pattern]) => pattern.test(result.message ?? ''));
  if (specific) return specific[1];
  const comparison = result.verdict === 'WRONG_ANSWER' && COMPARISON[language];
  if (comparison) return comparison;
  switch (result.verdict) {
    case 'TICK_LIMIT':
      return 'Procure ações demoradas ou esperas repetidas. O relógio simulado e as instruções têm limites próprios.';
    case 'INSTRUCTION_LIMIT':
      return 'Examine a condição de saída e meça quantas vezes o trecho principal roda.';
    case 'MEMORY_LIMIT':
      return 'Limite as coleções mantidas durante a execução e verifique a base de chamadas recursivas.';
    case 'INVALID_ACTION':
      return 'Consulte o sensor que confirma se a ação é válida nesse estado.';
    case 'WRONG_ANSWER':
      return 'Compare o retorno com a saída esperada. Tente reproduzir o erro com uma entrada menor.';
    case 'OBJECTIVE_NOT_REACHED':
      return 'Compare o estado final com cada condição da tarefa. Depure o primeiro objetivo que ficou pendente.';
    default:
      return (
        result.message ??
        'Inspecione o caso público no Laboratório e registre o estado antes e depois da ação.'
      );
  }
}
