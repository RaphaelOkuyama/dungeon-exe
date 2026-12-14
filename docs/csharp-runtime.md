# Runtime C# do Feiticeiro

O `RuntimeRegistry` seleciona `csharp` e identifica artefatos pelo par `csharp-2` e `csharp-ast-1`. O lexer e o parser produzem a AST com posições. O compilador resolve tipos, sobrecargas, locais, membros e operações desbloqueadas antes do primeiro efeito. A execução cooperativa usa a mesma sessão e o mesmo agendador de guilda que as outras linguagens.

- **Execução.** A VM cede controle por ticks de computação e por ações do host. A suspensão mantém o estado de uma execução. Parar cancela a execução e libera reservas, locks e tarefas no host.
- **Limites.** 20.000 caracteres, 6.000 nós, 48 frames, 1.000 itens por coleção, 2.000 caracteres por texto e 128 instâncias genéricas. Nenhum `catch`, `when` ou `finally` do jogador captura limite, cancelamento ou erro da API.
- **Estado.** Os campos estáticos pertencem à execução. O heap tem limite de alocação, coleções e texto. Frames e estruturas são medidos separadamente.
- **Ferramentas.** Diagnósticos, breakpoints, passos, profiler, práticas da Academia, Juiz, testes e replays usam a interface compartilhada. Watch avalia apenas expressões puras descritas pelo perfil. Ele recusa chamadas, propriedades e operadores do jogador.
- **Implantação.** TypeScript empacota o runtime junto ao jogo. O SDK do .NET é usado pelos testes diferenciais de desenvolvimento.

`csharp-2` acrescentou genéricos, delegates e os demais recursos da revisão e corrigiu formatação e ordem de coleções. Os custos não mudaram: determinismo, jornada, guilda, chefes, Slime e Abismo repetiram os mesmos ticks registrados com `csharp-1`.

[API C#](csharp-api.md) · [Custos](language-cost-model.md) · [Determinismo](csharp-determinism.md)
