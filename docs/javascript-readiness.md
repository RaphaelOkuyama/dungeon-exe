# Preparação técnica para JavaScript 14.1

O primeiro passo da 14.1 é avaliar parsers que produzam posições de origem confiáveis e funcionem offline. A escolha deve considerar licença, superfície de dependências, limites em entradas hostis e estabilidade de gramática. Uma AST externa pode servir de entrada para validação e execução cooperativa próprias. A decisão de biblioteca e o parser ficam na especificação da 14.1.

| Tema               | Questões para a especificação                                                                                                                                                       |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Superfície inicial | Avaliar `let`, `const`, números, booleanos, texto, arrays, funções, laços e controle de fluxo. Delimitar `var`, classes, módulos, exceções, `Map` e `Set` por marcos próprios       |
| Escopo             | Preservar escopo léxico de bloco e closure. Especificar TDZ, hoisting, redeclaração e mutabilidade para cada declaração suportada                                                   |
| Valores            | Definir `Number`, `NaN`, `Infinity`, `-0`, `undefined`, `null`, `===` e coerções. Escolher se `BigInt` entra e quando. Negar números incompatíveis nas operações de gameplay        |
| Coleções           | Preservar semântica de arrays, objetos, propriedades e referências dentro da VM. Limitar alocação, strings, arrays esparsos, recursão, trabalho de bibliotecas e travessias         |
| Runtime            | Estabelecer pontos de cessão para laços, ações, chamadas, exceções e esperas. Medir trabalho por operação e comprimento de entrada                                                  |
| Gameplay           | Usar IDs semânticos, valores validados e o mesmo agendador; decidir representação de erros e retornos ausentes. Mapear tecnologias comuns para construções JavaScript implementadas |
| Ferramentas        | Provedor de parser de Watch somente leitura, sonda de linha/coluna, mapa de escopos, mensagens pedagógicas e Monaco local                                                           |
| Testes             | Comparar o subconjunto com um Node.js fixado em desenvolvimento, exercitando precedência, coerção, escopo, closures, limites e erros, e manter as provas de gameplay separadas      |

JavaScript da linguagem e o ambiente que a hospeda são contratos distintos. DOM, `fetch`, `process`, módulos nativos, relógio real, rede e sistema de arquivos ficam fora da integração de gameplay. Uma implementação sandbox precisa trabalhar com valores do jogo e memória limitada. Planejar uma revisão de acessos por protótipo, metaprogramação, objetos hospedeiros e fonte importada antes de ativar o runtime no catálogo.
