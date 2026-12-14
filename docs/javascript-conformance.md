# Conformidade JavaScript (14.1)

Este documento registra duas evidências de conformidade da VM JavaScript do Dungeon.exe: uma amostra do Test262 e o diferencial contra o Node. Nenhuma das duas sustenta a afirmação de conformidade integral com o ECMAScript. A VM implementa um perfil estrito e reduzido, descrito em `javascript-subset.md`.

## Amostra do Test262

- **Fonte:** `https://github.com/tc39/test262`, revisão `022c08cbd30ff8936afc56e4dca5862fba8388af`, de 11/12/2026. A cópia foi feita por clone esparso e raso, só para leitura.
- **Recorte lido:** o harness, mais `test/language/{expressions,statements,block-scope,function-code,types}` e `test/built-ins/{Array/prototype,Map,Set,Math,String/prototype,Object/keys}`. São 26.027 arquivos.
- **Elegíveis:** 6.975 casos, pelas regras abaixo.
  - Ficam de fora os casos marcados com `module`, `async`, `raw`, `noStrict` ou `CanBlockIs*`.
  - Só entram casos que usam o harness padrão (`assert.js` e `sta.js`) e não marcam nenhuma feature.
  - Testes negativos só entram nas fases `parse` e `runtime`.
- **Seleção:** a amostra é estratificada pelos 148 diretórios de até três níveis. Os casos de cada diretório são ordenados pelo sha1 do caminho e a seleção percorre os diretórios em rodízio até chegar a **250 casos**.
- **Onde estão:** os casos ficam em `tests/test262/cases`, com a licença BSD original em `tests/test262/LICENSE`. O manifesto (`manifest.json`) registra a revisão, as regras e a lista de casos. Os resultados estão em `results.json`.
- **Teste:** `apps/game/src/runtime/test262.test.ts`. Com `T262_RECORD=1`, ele regrava os resultados. Sem a variável, exige que cada caso dê o mesmo resultado registrado.

### Adaptador

O adaptador é limitado. Ele só renomeia as chamadas do harness: `assert`, `assert.sameValue`, `assert.notSameValue`, `assert.throws`, `new Test262Error`, `$DONOTEVALUATE` e `$ERROR`. Os nomes novos apontam para funções escritas no próprio perfil JavaScript e postas antes do caso. O motivo é que o perfil não permite propriedades em funções, `this` nem `Object.is`.

O runtime não reconhece o Test262 nem trata nenhum caso de forma especial. Os casos rodam somente na VM do jogo, nunca no host.

### Classificação

- **Aprovado:** o caso positivo termina sem erro; o caso negativo de `parse` é recusado com erro de sintaxe; o caso negativo de `runtime` lança o tipo esperado.
- **Excluído:** o perfil recusa o caso, na análise estática ou na execução, com uma mensagem explícita de "indisponível neste perfil". Também conta como excluído o caso que usa um global fora da biblioteca documentada (`Function`, `eval`, `Date`, `arguments`, `isNaN`, `ReferenceError`...). O motivo fica gravado em cada resultado.
- **Reprovado:** qualquer outro resultado.

### Resultado

| Área                     | Aprovados | Reprovados | Excluídos |
| ------------------------ | --------- | ---------- | --------- |
| `language/expressions`   | 44        | 7          | 66        |
| `language/statements`    | 24        | 0          | 11        |
| `language/block-scope`   | 7         | 0          | 1         |
| `language/types`         | 6         | 0          | 2         |
| `language/function-code` | 0         | 0          | 2         |
| `built-ins/Math`         | 23        | 43         | 0         |
| `built-ins/Map`          | 1         | 1          | 2         |
| `built-ins/Set`          | 1         | 0          | 3         |
| `built-ins` (demais)     | 1         | 0          | 5         |
| **Total (250)**          | **107**   | **51**     | **92**    |

O registro por caso está em `tests/test262/results.json`.

As reprovações não escondem falhas de semântica. Elas se concentram em lacunas de biblioteca já documentadas:

- 37 casos usam funções de `Math` fora da lista do perfil, como `acos`, `cosh`, `imul` e `fround`.
- Seis usam as constantes `Math.LN10`, `Math.SQRT2` e semelhantes.
- Vários usam `Number.POSITIVE_INFINITY`, `Number.NEGATIVE_INFINITY` e `Number.NaN`, que o perfil não expõe.
- Alguns dependem de conversão por `valueOf`/`toString` de objetos do jogador. É uma divergência deliberada: a VM não chama código do jogador numa conversão implícita (`javascript-subset.md`, "Igualdade").

Não se afirma conformidade integral com o ECMAScript.

## Diferencial contra o Node

`apps/game/src/runtime/javascript.diff.test.ts` roda cada programa no Node 24.13.1 (`node:vm`, modo estrito) e na VM do jogo e exige saída idêntica. São 37 programas. Os 14 novos nesta conclusão cobrem:

- sombreamento de variáveis;
- argumentos ausentes e extras;
- identidade de arrays e objetos;
- mutação compartilhada;
- chave de `Map` mutável;
- `SameValueZero`;
- propriedades numéricas;
- `sort` padrão e com comparador;
- callbacks;
- closure por iteração em `for` e `while`;
- Unicode;
- exceções e ordem de `finally`;
- retornos antecipados.

A mesma suíte tem 22 tentativas de escape. Todas são recusadas antes de alterar a campanha. Essas tentativas não dependem de uma lista de palavras: constroem chaves em tempo de execução (`"con" + "structor"`, `["const","ructor"].join("")`, `"__pro" + "to__"`, `"proto" + "type"`), usam `this` global, `Function.prototype.call` como valor, `Object.getPrototypeOf`, recursão sem fim e array excessivo. Parâmetros padrão, rest e rótulos ficam fora do perfil e são recusados estaticamente.

## Estabilização da 14.1

A revisão e os 250 arquivos continuam iguais. O registro inicial está em [results-14.1.json](../tests/test262/results-14.1.json). O registro atual tem **110 aprovados, 48 reprovados e 92 excluídos**. A [matriz de auditoria](test262-audit-14.1.md) identifica os 51 casos iniciais, o diagnóstico original e o resultado atual. Os 48 permanecem contabilizados como falhas da amostra. Os mesmos 92 foram excluídos por sintaxe vetada, referência a globais ausentes ou recusa explícita do perfil. Os motivos individuais estão no [registro atual](../tests/test262/results.json).

Três aprovações novas vêm da biblioteca `Number`: zero positivo na coerção de `false`, igualdade abstrata com `NaN` e multiplicação envolvendo infinitos. No diferencial Node, 44 programas cobrem o perfil e 22 recusas cobrem a fronteira. Os casos adicionados incluem TDZ dos cabeçalhos de laço, closures criadas no inicializador de `for`, consumo parcial de iterador na desestruturação, validação de callbacks vazios, identidade de funções e o receptor de métodos nativos.

As reprovações restantes exigem biblioteca adicional, reflexão sobre protótipos, wrappers de `Boolean`, `Math.random` ou coerção implícita por métodos definidos pelo jogador. O resultado delimita um perfil reduzido.
