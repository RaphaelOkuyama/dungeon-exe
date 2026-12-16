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
  go: [
    [
      /não usad/i,
      'Go recusa variável ou import sem uso. Use o valor, apague a declaração ou descarte com _ = x.',
    ],
    [
      /não é suportad|fora do perfil|não existe no perfil/i,
      'O recurso é Go válido, mas o jogo não o implementa. O Grimório mostra a forma disponível.',
    ],
    [
      /deadlock/i,
      'Todas as goroutines esperam. Confira se cada envio tem um receptor e se algum canal precisa ser fechado.',
    ],
    [/closed channel/i, 'O canal já foi fechado. Só quem envia fecha, e apenas uma vez.'],
    [/nil map/i, 'O map é nil. Crie com make(map[K]V) ou com um literal antes de gravar.'],
    [/nil pointer/i, 'O ponteiro ou a interface é nil. Teste != nil antes de usar.'],
    [
      /index out of range|slice bounds/i,
      'Os índices vão de 0 até len(s) - 1. Confira o limite do laço e os slices vazios.',
    ],
    [/interface conversion/i, 'Use v, ok := x.(T) ou um switch de tipos antes de converter a interface.'],
    [/divide by zero/i, 'Trate o divisor igual a zero antes da divisão inteira.'],
    [
      /variáveis, mas|valor\(es\)/i,
      'Receba todos os valores devolvidos: v, ok := f(). Use _ para descartar um deles.',
    ],
    [
      /não serve como|não cabe|incompatíve/i,
      'Go não converte tipos sozinho. Converta com int(x), float64(n) ou string(r) quando fizer sentido.',
    ],
    [
      /goroutine|main/i,
      'Só a goroutine main chama as funções do jogo. Use canais para trazer resultados das outras.',
    ],
    [/profundidade|recurs/i, 'Verifique o caso base e se cada chamada diminui o problema.'],
    [/return/i, 'Revise os caminhos da função. Todos precisam terminar com return do tipo declarado.'],
    [/conhecimento|bloqueada/i, 'Abra a Árvore do Conhecimento para ver os pré-requisitos.'],
  ],
  c: [
    [
      /fora do perfil|fora do subconjunto/i,
      'O recurso é C válido, mas o jogo não o implementa. O Grimório mostra a forma disponível.',
    ],
    [
      /ponteiro de saída/i,
      'Resultados opcionais da API voltam pelo último argumento: int v; if (get_x(&v)) { ... }. Só leia v quando a função devolver true.',
    ],
    [
      /NULL/,
      'O ponteiro é NULL. Teste p != NULL antes de usá-lo e confira se a função devolveu true antes de ler o valor de saída.',
    ],
    [
      /fora dos limites|saiu do bloco/i,
      'Os índices vão de 0 até N - 1. Confira o limite do laço, o len dos arrays da API e o tamanho pedido ao malloc.',
    ],
    [
      /já liberada|free\(\) duplo|pendente|não existe mais/i,
      'O ponteiro aponta para memória que já acabou: liberada com free ou de uma função que terminou. Libere uma única vez, no fim do uso, e não guarde endereços de variáveis locais.',
    ],
    [
      /free\(\) (só libera|recebeu)|realloc\(\) precisa/i,
      'free e realloc só aceitam o ponteiro devolvido por malloc, calloc ou realloc, sem deslocamento.',
    ],
    [
      /sem valor inicial|não inicializad/i,
      'O valor foi lido antes de ser gravado. Inicialize a variável na declaração e grave os bytes do malloc antes de ler, ou use calloc.',
    ],
    [
      /Estouro de/i,
      'Estouro de inteiro com sinal é comportamento indefinido em C. Use long ou teste o limite (INT_MAX) antes da conta.',
    ],
    [/por zero/i, 'Trate o divisor igual a zero antes da divisão ou do resto.'],
    [
      /Deslocamento/i,
      'O deslocamento precisa ficar entre 0 e a largura do tipo menos 1, sobre um valor não negativo.',
    ],
    [
      /esperava .*recebeu|entre ponteiro e inteiro|não aceita/i,
      'C não converte texto em número nem ponteiro em int. Compare o tipo declarado com a assinatura do Grimório.',
    ],
    [
      /literal de texto|somente leitura|const/i,
      'Literais de texto, dados do jogo e objetos const não mudam. Copie para um array char seu (strcpy) antes de alterar.',
    ],
    [
      /memória dinâmica|Alocações vivas|retidos demais|grande demais/i,
      'A memória acabou. Libere com free o que não usa mais e não chame malloc num laço sem o free correspondente.',
    ],
    [/sobrepostas/i, 'Origem e destino se sobrepõem. Use memmove.'],
    [
      /Asserção falhou/i,
      'Um assert falhou: a condição mostrada era falsa. Pause antes da linha e confira os valores.',
    ],
    [/Pilha C|profundidade|recurs/i, 'Verifique o caso base e se cada chamada diminui o problema.'],
    [/sem return/i, 'Revise os caminhos da função. Todos precisam terminar com return do tipo declarado.'],
    [
      /não foi declarad/i,
      'Declare a variável com o tipo antes de usá-la, e as funções acima de main ou com um protótipo.',
    ],
    [/conhecimento|bloquead/i, 'Abra a Árvore do Conhecimento para ver os pré-requisitos.'],
    [
      /Esperava/i,
      'Toda instrução termina com ponto e vírgula. Confira também chaves e parênteses perto da linha.',
    ],
  ],
  cpp: [
    [
      /fora do perfil|fora do subconjunto|no C\+\+ do jogo/i,
      'O recurso é C++ válido, mas o jogo não o implementa. O Grimório mostra a forma disponível.',
    ],
    [
      /std::optional vazio/i,
      'Resultados opcionais da API voltam como std::optional. Teste if (auto v = get_x()) ou use value_or antes de ler *v.',
    ],
    [/nullptr/, 'O ponteiro é nullptr. Teste p != nullptr antes de usar *p ou p->membro.'],
    [
      /out_of_range|fora do intervalo\.|Indexação além/i,
      'Os índices vão de 0 até size() - 1. Confira o limite do laço; at() lança std::out_of_range e operator[] fora do limite é comportamento indefinido.',
    ],
    [
      /delete duplo|delete\[\] duplo/i,
      'Cada new recebe um único delete. Prefira objetos locais e contêineres da biblioteca: o destrutor libera sozinho (RAII).',
    ],
    [
      /já destruíd|pendente/i,
      'O objeto já foi destruído: saiu do escopo, foi deletado ou o contêiner mudou. Não guarde referências ou ponteiros para locais nem para elementos de um vector que cresce.',
    ],
    [
      /new\[\]|delete\[\]|não veio de new/i,
      'Use delete para new e delete[] para new[], sempre no ponteiro devolvido.',
    ],
    [
      /vazamento/i,
      'Memória criada com new ficou sem delete. Prefira variáveis locais e std::vector, que se liberam no fim do escopo.',
    ],
    [
      /não inicializad|sem valor/i,
      'O valor foi lido antes de ser gravado. Inicialize a variável na declaração ou no construtor.',
    ],
    [
      /não capturada/i,
      'Uma exceção saiu de main. Envolva o trecho em try { ... } catch (const std::exception& e) { ... }.',
    ],
    [
      /Estouro/i,
      'Estouro de inteiro com sinal é comportamento indefinido. Use long ou teste o limite antes da conta.',
    ],
    [/por zero/i, 'Trate o divisor igual a zero antes da divisão ou do resto.'],
    [
      /Nenhum construtor|Nenhuma sobrecarga|não converte|esperava .*recebeu/i,
      'Os tipos dos argumentos não batem com nenhuma assinatura. Compare com a assinatura do Grimório; enum class não vira int sem static_cast.',
    ],
    [/conhecimento|bloquead/i, 'Abra a Árvore do Conhecimento para ver os pré-requisitos.'],
    [
      /Esperava/i,
      'Toda instrução termina com ponto e vírgula, e toda class ou struct termina com };. Confira também chaves e parênteses.',
    ],
  ],
  rust: [
    [
      /use-after-move|já foi movida|movido dentro do laço/i,
      'Em Rust, valores não-Copy (String, Vec, structs) têm dono único. Empreste com &valor ou duplique com .clone() antes de mover.',
    ],
    [
      /mutável mais de uma vez|emprestada como imutável|emprestada como mutável|enquanto estiver emprestada/i,
      'As regras de borrowing permitem vários &T ou apenas um &mut T exclusivo por vez. Encerre o uso de uma referência antes de criar outra mutável.',
    ],
    [
      /imutável|let mut/i,
      'Variáveis em Rust são imutáveis por padrão. Declare com `let mut nome = ...` para reatribuir ou emprestar como &mut.',
    ],
    [
      /dangling|pendente|Tempo de vida insuficiente|não vive o suficiente/i,
      "Referências não podem sobreviver ao dado original. Retorne o valor por posse (owned) ou vincule o lifetime 'a a um parâmetro de referência.",
    ],
    [
      /não implementa o trait/i,
      'Adicione `impl Trait for Tipo` ou `#[derive(...)]` para satisfazer o bound exigido pela função genérica.',
    ],
    [
      /Option::None|unwrap\(\)/i,
      'Resultados opcionais da API voltam como Option<T>. Prefira `if let Some(v) = ...`, `match` ou `.unwrap_or(padrao)` em vez de `.unwrap()`.',
    ],
    [
      /fora dos limites/i,
      'Os índices vão de 0 até len() - 1. Use `.get(i)` para receber Option<&T> com segurança.',
    ],
    [
      /unsafe/i,
      'Código unsafe é proibido no perfil seguro do Cavaleiro Rúnico. Use referências seguras, Vec<T>, Option<T> e Box<T>.',
    ],
    [
      /fora do perfil/i,
      'Esse recurso Rust está fora do perfil determinístico do jogo. Consulte o Grimório para a alternativa segura.',
    ],
    [
      /operador '\?'/i,
      'O operador ? só pode ser usado dentro de funções que retornam Option ou Result compatível.',
    ],
    [/por zero/i, 'Verifique se o divisor é diferente de zero antes de dividir ou calcular o resto.'],
    [
      /Estouro/i,
      'O cálculo excedeu a faixa do tipo inteiro. Use i64 ou valide os limites antes da operação.',
    ],
    [
      /recurs|frames/i,
      'Verifique o caso base e se cada chamada recursiva reduz o problema (limite: 48 frames).',
    ],
    [
      /conhecimento|bloquead/i,
      'Abra a Árvore do Conhecimento para conferir os pré-requisitos deste recurso.',
    ],
    [
      /Esperado/i,
      'Confira ponto e vírgula, chaves, anotações de tipo e fechamento de parênteses perto da linha indicada.',
    ],
  ],
};
const COMPARISON: Partial<Record<LanguageId, string>> = {
  javascript:
    'Compare o retorno com a saída esperada. Prefira === a ==, que converte tipos (0 == false é true).',
  java: 'Compare o retorno com a saída esperada. Para textos e objetos use equals(): == compara referências. Divisão entre int descarta a fração.',
  go: 'Compare o retorno com a saída esperada. Divisão entre inteiros trunca. Structs e arrays são copiados na atribuição; slices e maps compartilham os dados.',
  c: 'Compare o retorno com a saída esperada. Divisão entre inteiros trunca. Textos se comparam com strcmp, não com ==. Structs são copiadas na atribuição; ponteiros compartilham os dados.',
  cpp: 'Compare o retorno com a saída esperada. Divisão entre inteiros trunca. std::string compara com ==, mas const char* compara endereços. Objetos são copiados na atribuição; referências e ponteiros compartilham os dados.',
  rust: 'Compare o retorno com a saída esperada. Divisão entre inteiros trunca. Lembre das regras de ownership e borrowing: &T empresta sem mover, e Option/Result exigem tratamento explícito.',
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
