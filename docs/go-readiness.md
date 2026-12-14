# Preparação para Go

Este documento registra critérios para a 14.4. A implementação Go deve começar após revisão do relatório da 14.3.

1. Congelar a linha de base C# (`csharp-2`) e repetir os contratos, Torre, jornada, Gênesis e comparações temporais anteriores.
2. Fixar uma versão Go de referência e começar o diferencial pelo modelo de valores, slices, mapas, interfaces e tipos concretos.
3. Delimitar goroutines, channels, select e bibliotecas conforme determinismo e orçamento do agendador existente.
4. Reusar `BoundaryValue`, catálogo da API, perfil de conhecimento, persistência e ferramentas. Testar o jogo offline sem depender da instalação local de Go.
5. Revisar as divergências de combate e o escopo da auditoria por operação. A varredura de `operationMatrix.test.ts` já compara as 339 operações; Go precisa entrar nela. As 97 chamadas comparadas só pelo erro de contexto pedem cenários próprios.

[Relatório 14.3](report-14.3.md) · [Dívida de balanceamento](cross-language-balance-debt.md)
