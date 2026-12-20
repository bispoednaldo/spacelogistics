# Paridade app -> web (referência: o app)

Fonte: `src/theme.ts`, `src/ui.tsx`, `App.tsx`, `src/secoes.tsx`, `src/screens/*`, `src/icones.ts`.

## Cores (hex)
Marca (fixas): deep `#0B1F3A`, cyan `#18C7D8`, orange `#FF6A1F`, acao `#C94509`, white `#FFFFFF`, onDark `#C5D0E4`, blue `#1650E0`.

| token | claro | escuro |
|---|---|---|
| bg | #F2F5FA | #061020 |
| card | #FFFFFF | #122647 |
| tx | #0B1F3A | #F2F5FA |
| graphite (texto corrido) | #1E2430 | #F2F5FA |
| mut | #4E5A70 | #B4C0D6 |
| line | #CFD8E8 | #2C4470 |
| ctl (borda de campo/botão sec.) | #7B89A6 | #6A82AE |
| btn (botão primário) | #1650E0 | #2F66F0 |
| hero (card escuro) | #0B1F3A | #1A3A6C |
| act (links, aba ativa) | #1650E0 | #7FA6FF |
| ok | #12A150 | #35C476 |
| okText | #0C7A3D | #35C476 |
| okBg | #E3F5EA | #0F3A2E |
| warn | #F2B200 | #F2C94C |
| warnBg | #FFF8E6 | #3A2E0B |
| warnText | #7A5800 | #F2C94C |
| err | #E5383B | #FF8A8C |
| errText | #B3202A | #FF8A8C |
| errBg | #FDEBEC | #3A2440 |
| track (fundo de barra) | #DFE5F0 | #2C4470 |
| seg (abas, cartão de total, ícone de menu) | #E6ECF6 | #1C335C |

Extras no código: borda translúcida no cabeçalho/hero `#FFFFFF33`; queda em card escuro `#FF9457`; fundo de folha `#0008`.

## Fontes e tamanhos
Famílias: Space Grotesk 700 (`h`, títulos/números), Space Grotesk 500 (`hm`), Inter 400 (`t`), Inter 500 (`tm`), Inter 600 (`tb`), IBM Plex Mono 500 (`m`).
- h1: Space Grotesk 700, 24, cor tx
- h2: Space Grotesk 700, 18, tx
- big: Space Grotesk 700, 36, tx
- t (texto): Inter 400, 15, linha 22, cor graphite
- b (negrito): Inter 600, 15, tx
- mut: Inter 400, 13, mut
- m: Plex Mono 500, 13, mut
- rótulo de campo: Inter 500, 13, mut, margem inferior 4
- campo/seletor: Inter 400, 16, tx
- botão: Inter 600, 15 (botão "acao": Space Grotesk 700, 15); texto branco no primário/ação, tx no secundário, errText no perigo
- aba (segmentado): Inter 600, 13; ativa tx, inativa mut
- menu inferior: 12 (ativa Inter 600 + cor act; inativa Inter 500 + mut)
- cabeçalho: saudação Inter 400 13 onDark; nome Space Grotesk 700 17 branco; seletor de mês Inter 600 13 branco
- valor do Destaque: Space Grotesk 700 36 branco; anel: Space Grotesk 700 14
- célula do calendário: dia Inter 400 11 mut; selo Inter 600 11; valor Space Grotesk 700 15 tx

## Espaçamento e raios
Escala: s1 4, s2 8, s3 12, s4 16, s5 24. Conteúdo: padding 16, gap 16, rodapé 40.
Raios: card 14 (borda 1 line, padding 16, gap 12); botão 12 (altura mín. 48, borda 1); campo 10 (altura mín. 48, borda 1 ctl, padding horizontal 12); chip 999 (altura 44); abas 12 (padding 3, aba interna 10, altura 44); seletor de mês 14; barra de progresso 4 (altura 8); folha inferior 20 no topo (padding 24); cabeçalho 16 embaixo (fundo deep); botão central "+" 56x56 raio 16, fundo acao, sobe 22 sobre a barra; botão redondo do cabeçalho 44x44 raio 22 borda `#FFFFFF33`; ícone de menu 40x40 raio 10 fundo seg; célula do calendário raio 8.
Alvo de toque mínimo 44.

## Barra de progresso (Barra)
Altura 8, raio 4, fundo track, preenchimento `btn` por padrão. Metas ("Minhas metas" e meta de ganho/anel no Início): ao chegar a 100% ou mais a barra (e o anel do Líquido) fica verde `ok` (#12A150 claro / #35C476 escuro). No card escuro do Destaque a barra é laranja (`orange`) e vira `ok` ao bater 100%.

## Ícones (Bootstrap Icons 1.13, viewBox 16, preenchimento cor do texto; paths em `src/icones.ts`)
Menu inferior (motorista): Início `casa`/`casa_f`; Dias `dias`/`dias_f`; botão central `mais_um` (branco, 24); Relatórios `relatorios`/`relatorios_f`; Meta `destino`/`destino_f`. Rótulos exatos: "Início", "Dias", "Relatórios", "Meta". Ativo usa a versão `_f` e cor act.
Menu inferior (gestor): Início `casa`, Motorista `foguete`/`foguete_f`, Empresas `empresas`/`empresas_f`, Mais `mais`.
Cabeçalho: voltar `voltar` (branco), conta `usuario` (branco), mês `chevron_b` 13. Seletor de mês: `esq`/`dir` 20. Seletor/lista suspensa: `chevron_b` 16 mut. Linha com ação: `avancar` 14 mut.
Menu Mais: Dias `dias`, Relatórios `relatorios`, Fechamento da quinzena `cadeado`, Configurações `engrenagem` (ícone 20 cor act em quadrado seg).
Logo: Simbolo (quadrado deep raio 24, "S", ponto laranja, foguete ciano a 45 graus).
Demais nomes disponíveis: alerta, caixa, cal, coleta, conta, doc, ajustes, nuvem, pessoas, relogio, certo, x, acima, abaixo.

## Bloco Calendário (motorista; `Calendario` em `src/secoes.tsx`, com `naoTrab`)
Card padding horizontal 12. Ordem:
1. Título (b): "<Mês por extenso com inicial maiúscula> dia a dia" (ex.: "Dezembro de 2026 dia a dia" conforme `nomeMes`).
2. Legenda (mut): "Pacotes entregues" + (se houver meta de taxa) " · ✓ verde = na meta, ↓ vermelho = abaixo da meta" + " · toque num dia para ver o ganho".
3. Grade de 7 colunas (14,285% cada): cabeçalho "dom seg ter qua qui sex sáb" (mut 13, centralizado); células vazias até o 1º dia (dia da semana do dia 1, domingo = 0); uma célula quadrada por dia (aspect 1, padding 1,5 externo).
   - Dia: borda 1 line; fundo: na meta okBg, abaixo errBg, com registro sem meta seg, sem registro transparente; dia futuro sem registro: borda tracejada; hoje: borda 2 tx; selecionado: borda 2 act; insucessos acima da média do mês (média de insucessos por dia com registro, só com 2+ dias): borda 2 err.
   - Canto superior: número do dia (esq) e selo "✓" (okText) ou "↓" (errText) (dir) quando há meta de taxa.
   - Base: pacotes entregues (Space Grotesk 700 15). Dia sem registro não é tocável.
4. Detalhe do dia tocado (borda superior line, padding 12): (b) "dd/mm/aaaa · R$ <líquido> líquidos" (gestor: ganho bruto sem "líquidos"); (mut) "<n pacotes> · taxa X% · <n insucessos> (média N/dia[, acima da média])"; (mut) "Ganho bruto R$ ..." (no motorista sempre; no gestor só se houver despesa).
5. Rodapé "Dias não trabalhados" (borda superior line): linha (b) "Dias não trabalhados" + % à direita; Barra (cor act); (mut) "<N> de <M dias> sem registro[ até hoje no mês atual]"; se houver datas faltando (dias passados sem registro; hoje só depois de lançado): botão texto act "▸ Ver as datas sem registro" / "▾ Esconder as datas"; cada data: "<dia da semana>, dd/mm/aaaa[ · bloqueado]" + botão sec "Registrar" (ou "Pedir liberação" se bloqueado).
No Início do motorista o Calendário aparece com os 4 blocos de cima (1 a 5).

## Telas do motorista

Cabeçalho fixo (fundo deep, cantos inferiores 16): símbolo 34 (ou voltar), saudação ("Bom dia,"/"Boa tarde,"/"Boa noite,": antes das 12h / 12 a 17h / depois) + nome, botão conta. Faixas de status opcionais abaixo: "Sessão expirada · entrar de novo", "N aguardando envio", "Enviar agora", "offline", "N envio(s) recusado(s) · resolver".
Menu inferior: Início, Dias, [+ Registrar dia], Relatórios, Meta.

### Início (ordem dos blocos)
1. Cartões "Envio não aceito · dd/mm" (se houver recusados).
2. Seletor de mês (setas + mês).
3. Destaque escuro: "Líquido no mês" (anel com % da meta mensal, laranja; verde ao chegar a 100%), valor, "↑ +x% vs mesmo período de <mês>", "1 a <d> de <mês>: R$ ...", extra.
4. Quinzena (só no mês atual, se houver quinzena encerrada): "<n>ª quinzena de <mês>" + status (✓ quando pago).
5. Cartão de hoje (só no mês atual): "Hoje: N pacotes · R$ líquidos" ou "Hoje ainda sem registro"; sub "Toque para conferir ou ajustar." / "Lance os pacotes ao fim da rota."; botão ação "Abrir" / "Registrar".
6. Card de linhas: Pacotes entregues (sub: insucessos), Taxa de sucesso, Líquido por hora (sub: pacotes/h), Líquido por parada, Horas trabalhadas (sub: "por dia"); valor h2 à direita, variação abaixo.
7. "Onde estão os insucessos".
8. "Calendário" (bloco acima).
9. "Quinzenas do mês".
10. "Últimos 6 meses".
11. "Comparação com <mês>" (campo líquido, sem dias).
12. "Por empresa" (só com mais de uma empresa ou metas por empresa).
13. "Despesas do mês" (vazio: "Sem despesas neste mês. Elas ficam só neste aparelho.").

### Dias
h1 "Dias"; seletor de mês; campo "Buscar dias" (placeholder "Ex.: 12/12 ou sáb"); seletor "Empresa" (se mais de uma); seletor "Período" ("Mês inteiro", "1ª quinzena (1 a 15)", "2ª quinzena (16 em diante)"); aviso de mês fechado ("Mês fechado. Para corrigir um dia, peça ao gestor para liberar a edição."); card "Total do período · N dias" (Entregues, Taxa, Horas, Ganho bruto, Despesas, Líquido, em 3 colunas); cartões de dia; "Mostrar mais (N restantes)"; vazio "Nenhum registro neste mês." / "Nenhum registro com esses filtros." + "Limpar filtros"; "Compartilhar CSV".

### Registrar / Editar dia
h1 "Registrar dia" ou "Editar dia"; Data, Empresa; avisos (já existe registro, "Rascunho recuperado", dia bloqueado com "Motivo do pedido" e "Pedir liberação"); por rota ("Rota N" se mais de uma): Entregues *, Insucessos *, Início * (08:00), Término * (17:00), Paradas; "Detalhes da rota" (expansível, "▸"/"▾"): Nome da rota e, para o motorista, texto "Valor por pacote R$ ... : definidos pelo gestor para a empresa."; "+ Adicionar rota"; "Despesas · só neste aparelho" (+ Adicionar; categoria, "Valor (R$)", "Remover", "+ Adicionar despesa", "Ficam só neste aparelho: o gestor não as vê."); prévia; botão "Salvar dia"; "Compartilhar resumo do dia"; "Excluir dia".

### Relatórios
h1 "Relatórios"; "1. Escolha o mês"; "2. Escolha o período" (mês inteiro / quinzena); "3. Tipo de relatório"; resumo (faixa, cartões de valores); "4. Exportar": "Salvar em PDF", "Exportar para Excel (.xlsx)", "Copiar dados para planilha". Vazio: "Sem registros neste período. Escolha outro mês ou período."

### Meta (rota "metas", título "Minhas metas")
h1 "Minhas metas"; (mut) "Só você vê e edita. Ficam salvas na sua conta e aparecem em qualquer aparelho em que você entrar."; card 1: campo "Meta mensal (R$)", Barra (verde ao chegar a 100%), "Já fez R$ ... (x%). Faltam R$ ...." (sem meta: "Defina um valor para acompanhar o progresso no Início."); card 2: "Meta de pacotes entregues", abas Semanal/Mensal, campo "Pacotes por semana"/"Pacotes por mês", Barra (verde a 100%), "Esta semana|Este mês: N de M pacotes (x%)."; botão "Salvar metas".

### Conta
h1 "Conta"; card nome, e-mail, "Perfil: ...", "Veículo: ... · placa ..."; "Modo de uso" (Gestor/Motorista, se ambos); "Despesas deste aparelho" (Baixar backup, Restaurar backup, Restaurar cópia automática); "Tema" (Claro/Escuro/Automático); botão perigo "Sair"; rodapé "Versão x (y)".

### Aviso de atualização
Card flutuante acima do menu, borda 2 act: título "Atualização <versão>"; abaixo, na mesma linha e com larguras iguais: botão primário "Atualizar" (durante o download: "Baixando… N%", desabilitado) e secundário "Depois". Erro em mut abaixo; "Abrir ajustes de instalação" quando falta permissão.
