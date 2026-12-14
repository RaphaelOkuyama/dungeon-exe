# Benchmarks da implementação 11

## Legado sem desafios ativos

A auditoria anterior comparou os bundles pré-10 e pré-11. As 12 variações ficaram entre −6,4% e −1,5%. A bisecção da sonda de depuração recuperou 3,9% no laço de CPU. Os outros cenários variaram de −1,5% a +1,9% na mesma bisecção. O custo estrutural remanescente da 10 ficou sem causa isolada. [Histórico](benchmarks/ab-11-pre10-vs-pre11.txt) · [Bisecção](benchmarks/ab-11-probe-bisect.txt)

Pré-11 versus versão com os desafios integrados, três rodadas intercaladas, três amostras de 175 ms. A rodada de triagem variou de −11,0% a +2,4%. Coleções, criaturas econômicas e fabricação foram os três casos acima de 5% de perda. Esses valores são de débito de ticks e não representam custo dos tabuleiros em execução. [Saída](benchmarks/ab-11-final.txt) · [Amostras](benchmarks/ab-11-final.json)

Em nova medição isolada dos três casos, com três rodadas e cinco amostras por rodada, coleções ficaram em −2,0%, criaturas em −1,1% e fabricação em −3,6%. As três quedas acima de 5% da triagem não se repetiram. Essa comparação mede a diferença desde a referência pré-11. [Saída](benchmarks/ab-11-isolado.txt) · [Amostras](benchmarks/ab-11-isolado.json)

## Carga dos desafios

A matriz executou 48 casos de Python sobre dez jogos, com duas seeds. O tempo de execução por caso variou de 0,33 a 389,28 ms. A operação de produzir e clonar o snapshot variou de 0,31 a 0,53 ms. O JSON do mundo variou de 24.006 a 30.246 bytes. O delta de heap ficou entre −13,0 MB e +10,9 MB com coleta normal do Node. Ele mede diferença entre observações e deixa pico e retenção em aberto. [48 casos](benchmarks/strategies-11.json)

O Cerco, Tetraminós e Ampulheta têm prazos no relógio global. O teste da Ampulheta comparou lote de um tick com lote de 701 e registrou o mesmo encerramento no tick 4.001. A reprodução da Serpente registrou pontos enviados por Python e recompôs a tentativa no Laboratório.

A carga com 32 agentes e seed 29 simulou 10.000 ticks por amostra. Foram três amostras e um aquecimento por configuração. As taxas abaixo são da amostra mediana. No cenário com oito desafios, oito aventureiros executam sensores e esperas no Sudoku em lugar das tarefas de produção. As taxas descrevem cargas diferentes.

| Instalações | Sudokus ativos | Ticks/s | Instruções | Eventos | Maior snapshot | Save do mundo |
| ----------: | -------------: | ------: | ---------: | ------: | -------------: | ------------: |
|           0 |              0 |  48.192 |     65.924 |  31.837 |        2,80 ms |  46.762 bytes |
|           0 |              8 |  58.603 |     49.654 |  23.144 |        1,84 ms |  51.181 bytes |
|          15 |              0 |  57.234 |     47.125 |  21.073 |        2,64 ms |  75.916 bytes |
|          15 |              8 |  68.756 |     34.184 |  13.982 |        1,38 ms |  80.264 bytes |

[Dados da escala](benchmarks/scale-11.json) · [Execução](benchmarks/scale-11.txt)

## Navegador e pacote

O pacote principal ficou em 6.644,17 kB e 1.797,10 kB gzip. Salão e Laboratório carregam sob demanda em pacotes de 5,47 kB e 38,29 kB. A renderização dos tabuleiros compartilha o pacote da campanha e a tela de replay reutiliza o mesmo renderizador. [Build](benchmarks/build-11.txt)

## Reprodução

```powershell
$env:BENCH11 = '1'
node node_modules/vitest/vitest.mjs run apps/game/src/challenges/bench11.test.ts
Remove-Item Env:BENCH11
node tools/bench-ab.mjs tools/ref/post-11.cjs
node tools/ab-compare.mjs tools/ref/pre-11.cjs tools/ref/post-11.cjs 3 docs/benchmarks/ab-11-final.json 3 175
```
