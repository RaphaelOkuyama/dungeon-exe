# Sistema de tipos C#

- **Números.** Inteiros usam representação exata, inclusive acima de 2⁵³. O compilador aplica promoções por largura e sinal. `float` arredonda para binary32 e `double` usa binary64. Divisão inteira trunca em direção a zero. `checked` verifica overflow e `unchecked` trunca na largura do tipo. Constantes são verificadas na compilação. Texto de `float` e `double` segue a formatação invariante do .NET.
- **Structs e boxing.** Atribuir, passar ou devolver uma struct copia os campos. Um campo de referência continua apontando para o mesmo objeto. Passar um valor para `object` faz boxing. O unboxing exige o tipo exato.
- **Enums.** Aceitam valores explícitos e conversão explícita para inteiros. O tipo base é sempre `int`.
- **Arrays.** Têm forma e tipo de elemento. Matrizes retangulares têm `Rank` e um índice por dimensão.
- **Nullable.** `T?` sobre tipos de valor oferece `HasValue`, `Value`, `GetValueOrDefault`, `??`, `??=` e operadores elevados. A análise de referências nulas do compilador .NET não é reproduzida.
- **Genéricos.** Cada combinação de argumentos gera um tipo próprio na compilação. O corpo genérico é verificado uma vez com tipos opacos, então só usa o que as restrições garantem. Campos static, `typeof(T)` e `default(T)` pertencem ao tipo fechado. Um programa pode ter até 128 instâncias; expansão infinita é recusada na compilação.
- **Delegates.** Um delegate guarda um alvo e um método. Lambdas e funções locais capturam a variável, não o valor. Cada iteração de `foreach` tem uma variável própria; o `for` compartilha uma.
- **Passagem.** `ref` e `out` apontam para a variável, o campo ou o elemento original. `in` impede escrita. O fluxo exige que todo `out` seja atribuído antes do retorno.
- **Despacho.** Métodos só são virtuais com `virtual`, `abstract` ou interface. `new` esconde o membro e mantém o despacho pelo tipo declarado.
- **Código do jogador em toda parte.** Propriedades, operadores, `ToString`, comparadores, predicados, construtores static e filtros `when` executam no mesmo orçamento de um método.

[Subconjunto e exclusões](csharp-subset.md)
