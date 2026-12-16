# Educação multilíngue (14.1)

O grimório e a Academia separam três camadas. Uma campanha nunca mostra páginas de outra linguagem como substituto.

1. **Conceito compartilhado** (`lessons.ts`, `LESSONS`): uma página por tecnologia, com título, por que importa, uso no jogo, mundo real e relações. Esse texto não fala de sintaxe.
2. **Apresentação por linguagem:** a camada JavaScript sobrescreve campos da página compartilhada com o mesmo id. São eles: sintaxe, parâmetros, retorno, exemplo, erros comuns, exercício e, quando o texto compartilhado cita construções do Python, também `what`. As páginas ficam em `lessonsJavaScript.ts` (23 páginas de linguagem) e `lessonsJavaScriptGameplay.ts` (118 páginas de gameplay). Ao todo, as 141 tecnologias têm página JS.
3. **Validação:** `lessons.javascript.test.ts` faz quatro checagens.
   - Cobertura total: toda tecnologia tem página JS.
   - Nenhum marcador Python nos campos exibidos: `None`, `True`, `False`, `def`, `elif`, `range(`, tupla, dicionário, `len(` e `.append(`.
   - Cada exemplo roda sem diagnóstico só com o fecho de pré-requisitos da tecnologia (`closureOf`).
   - Cada erro comum falha pelo motivo ensinado, nunca por bloqueio de conhecimento.

   As relações apontam para páginas JS existentes.

`lessonsFor(language)` monta a lista: para cada página compartilhada, aplica a camada da linguagem. Quando uma linguagem não tem camada para uma tecnologia, a página não aparece. Ela nunca cai para o texto de outra linguagem. Não existem estruturas vazias para linguagens futuras: uma linguagem nova precisa de uma camada própria e do mesmo teste.

## Conhecimento ensinado × cobrado

A conclusão da 14.1 alinhou a cobrança JS com a do Python em dois pontos (`frontend.ts`):

- A variável do cabeçalho de `for...of`/`for...in` faz parte do laço, como em `for x in`. Ela não exige o conhecimento `variables`.
- Um literal numérico negativo (`-1`) é um valor, não aritmética, e não exige `math`. `-n` continua exigindo `math`.

Sem esses ajustes, uma página não conseguiria mostrar um laço antes de `variables`, nem uma coordenada negativa antes de `math`. O mesmo conteúdo em Python podia. `javascript.test.ts` cobre os dois casos.

## Academia, contratos e Mentor

- A Academia usa as páginas da linguagem da campanha. O exemplo comentado de um contrato vem de `JAVASCRIPT_REFERENCES` (50 contratos).
- Os enunciados de contrato são neutros. O de frequência de runas agora diz "mapa (dicionário em Python; objeto ou Map em JavaScript)".
- O juiz compara o retorno por um contrato estrutural neutro (`education/returnedValue.ts`), descrito em `javascript-equivalence.md`.
- O Mentor JS responde a partir do erro real (TDZ, `const`, não declarado, `null`/`undefined`, função inexistente, recursão, bloqueio, limites, `NaN`/`Infinity`, tipos, `==`). É offline e determinístico.

## Auditoria da estabilização

Os testes executaram os exemplos das 141 tecnologias com seu fecho de pré-requisitos. O Juiz aprovou as referências dos 50 contratos JavaScript e a Torre chegou ao andar 30 em uma campanha nova. `judgeCases.ts` lê mensagens pelo valor de fronteira. `returnedValue.ts` compara os retornos estruturais do catálogo. A validação de `assert_true`/`assert_false` usa a truthiness da VM da campanha antes da passagem do argumento pelo adaptador de Laboratório. A próxima linguagem precisa fornecer seus exemplos e sua apresentação por tecnologia e reaproveita enunciados, objetivos e validação do catálogo.

## Java (14.2)

- `lessonsJava.ts` (linguagem) e `lessonsJavaGameplay.ts` (gameplay) cobrem as 141 tecnologias. `lessons.java.test.ts` aplica as mesmas checagens da camada JavaScript e recusa também marcadores dela.
- Tipos, classes, encapsulamento, construtores, composição, interfaces, lambdas, genéricos, herança e polimorfismo são ensinados dentro de tecnologias existentes. Nenhuma tecnologia nova foi criada, para que a árvore continue igual nas três classes.
- Cada exemplo é um programa completo, com `Main`, e roda só com o fecho de pré-requisitos.
- O Mentor lê o diagnóstico real do compilador ou da execução: tipos incompatíveis, variável sem valor, `null`, divisão inteira, índice, cast, retorno ausente, bloqueio e limites.
- O juiz chama um método `static` com retorno e parâmetros compatíveis com o contrato. Entradas chegam como array, `List` ou `Map`, conforme a assinatura do jogador.

## C# (14.3)

O Grimório usa `lessonsCSharp.ts` para conceitos do idioma e `lessonsCSharpGameplay.ts` para o catálogo de tecnologias. A Academia gera esboços tipados, prepara a implementação do contrato na mesma classe e versiona as submissões por linguagem. O teste do Grimório valida a execução e a rejeição de exemplos com o fecho de conhecimentos de cada página. A Torre passa por 30 andares com a campanha C# e recompensa serializada.

## C (14.5)

- `lessonsC.ts` (25 páginas de linguagem) e `lessonsCGameplay.ts` (116 páginas de gameplay, geradas com `cPrototype`/`cApiType`/`cEnumerator`) cobrem as 141 tecnologias. `lessons.c.test.ts` aplica as checagens das outras camadas e recusa marcadores de Python, JavaScript, Java e Go. `cDoc` traduz a documentação da API (`Resource.Gold` → `RESOURCE_GOLD`, `None` → `NULL`).
- Os conceitos de C entram nas tecnologias existentes, na ordem em que o runtime os cobra:

  | Tecnologia          | Conceito C                                                                            |
  | ------------------- | ------------------------------------------------------------------------------------- |
  | `variables`, `math` | tipos, inicialização, valor indeterminado, divisão inteira, estouro (UB)              |
  | `functions`         | funções antes do uso, protótipos, `typedef`, `enum`, `static` global                  |
  | `params`, `returns` | passagem por valor; um retorno, códigos de erro e o padrão `bool f(..., T *out)`      |
  | `lists`             | arrays, ponteiros, `&`, `*`, `sizeof`, limites e `NULL`                               |
  | `tuples`            | `struct`, cópia de valor, `->`, structs da API (`IntArray`)                           |
  | `dicts`             | tabela indexada por enum, arrays paralelos com `strcmp`, `ValueMap`                   |
  | `sets`              | array de `bool` e máscara de bits                                                     |
  | `debugger`          | sem exceções: `assert`, códigos de erro, comportamento indefinido detectado           |
  | `laboratory`        | testes `void test_nome(void)` e variável `static` local                               |
  | `numeric_tools`     | ternário no lugar de `min`/`max`, `abs`, `<math.h>`, cast para `int`                  |
  | `list_tools`        | `malloc`/`calloc`/`realloc`/`free`, uso após free, filas, pilhas, `qsort`, `string.h` |
  | `recursion`         | pilha de chamadas, limite de 48 quadros, estouro de `int`                             |

- O cabeçalho de contagem do `for` (`for (int i = 0; i < n; i++)`) só exige `for`, como em Java e no `range()` do Python (correção da 14.5 em `c/checker.ts`).
- O Mentor C lê o erro real da VM: `NULL`, acesso fora dos limites, uso após `free`, `free` duplo ou inválido, leitura não inicializada, estouro com sinal, escrita em literal ou `const`, memória esgotada, ponteiro de saída da API, tipos e ponto e vírgula.
- O catálogo de exercícios da Academia é neutro (sem campo por linguagem). C não tem exercícios próprios; os 50 contratos usam as referências de `education/cReferences.ts`.
