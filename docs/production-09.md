# Contrato de produção da implementação 09

## Auditoria da 08

O Worker executa um `World` autoritativo e um interpretador privado por membro. A arena, as reservas da guilda, o ledger, as mensagens, as expedições e as recompensas de primeira vitória são compartilhados. A jornada legítima recrutou e pôs 32 aventureiros em execução no tick 605.146. A baseline usa o bundle `tools/ref/pre-09.cjs` e o registro de escala `docs/benchmarks/pre-09-guild-reference.json`.

A fila da 08 completou 4.091 lotes com 8 agentes e 4.089 com 32, em 180.000 ticks. Um produtor cria um lote e executa `wait(40)`. O intervalo efetivo foi de cerca de 44 ticks por entrega. Os ticks de espera e inatividade agregados subiram de 1.022.062 para 4.644.121. O limite observado é a cadência do publicador. Em setores distintos, a mesma arena produziu 14.292 moedas com 8 agentes e 55.947 com 32 na mesma seed, evidência de capacidade livre. A produção industrial admite filas e máquinas independentes. Cabe ao script decidir a reposição e a distribuição.

## Propriedade

O estado opcional da base pertence a `WorldState`. O grid usa coordenadas inteiras e dimensões de terreno próprias. O registro de instalações reserva a área de construções e contém níveis, orientação, filas e prazos. A arena econômica conserva a sua grade.

O estoque legado, a capacidade de água e energia e o ledger continuam autoritativos. Materiais refinados têm IDs próprios e vivem no registro da base. Um lote no buffer ainda aguarda transferência. Uma peça recebe UID somente quando entra no inventário do aventureiro, pela API de equipamento existente. O catálogo industrial estende as receitas portáteis por referência.

## Tempo e empates

O relógio da campanha governa construções, mercado e indústria. A agenda da base limita o próximo salto de `World.skipIdle`. Após os eventos legados de um tick, a base conclui obras em ordem de ID e marca lotes vencidos. Processa as instalações por prioridade e ID. Em cada instalação, libera saídas antes de despachar a fila por prioridade e ID do lote. A reposição do mercado vem em seguida. Ações Python seguem pela ordem rotativa da guilda. Expirações de reservas respeitam seu prazo. Uma ordem aceita por script passa a pertencer à campanha.

## Obras e trabalhos

Construção e melhoria debitam a transação no aceite. O terreno fica comprometido imediatamente. A obra entra em operação no prazo publicado. Desmontagem exige instalação ociosa e buffer vazio. Devolve 40% dos recursos brutos do custo base, arredondados para baixo. Reposicionamento cobra custo e valida a área inteira. A planta admite 80 instalações e o registro industrial admite 128 trabalhos.

Um lote aguarda material, energia ou vaga. No início, a instalação valida insumos e energia no mesmo despacho e os debita juntos. A conclusão deposita um resultado no buffer se houver espaço. Caso contrário, retém o progresso completo até a saída ser liberada. A coleta transfere e remove o resultado uma única vez. Cancelar um lote que ainda aguarda libera a vaga. Depois do débito, cancelar consome o custo já aplicado. A janela de energia pode priorizar setores e conservar um piso. Trabalhos completos bloqueados por saída aguardam sem consumo.

## Comércio e restauração

O mercado local negocia gelatina, ossos, cristais e água. A cada 600 ticks, recompõe faltas ou absorve excessos de acordo com a taxa de cada material. O preço integral de até 30 unidades é calculado marginalmente antes do débito. O motor aplica o limite de preço do script, exige saldo e capacidade e preserva a margem inclusive entre estoques diferentes. Histórico e orçamento são persistidos.

O save industrial v11 inclui o estado opcional da base, agenda e lotes. Campanhas legadas mantêm seus dados e começam sem instalações. Scripts voltam inativos e a leitura não avança ticks nem reaplica custos ou entregas. O comando que inicia a atividade pode vir da administração da base ou de um script.
