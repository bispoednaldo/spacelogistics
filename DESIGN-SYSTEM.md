# Space Logistics: design system

Fonte: manual de marca. Web em `web/public/app.css`, app em `app/src/theme.ts`.
`web/tests/tokens.test.mjs` falha se as cores dos dois divergirem.

## Cores

| Uso | Web | App | Claro | Escuro |
|---|---|---|---|---|
| Fundo | `--bg` | `bg` | #F2F5FA | #061020 |
| Cartão | `--card` | `card` | #FFFFFF | #122647 |
| Texto | `--tx` | `tx` | #0B1F3A | #F2F5FA |
| Texto secundário | `--mut` | `mut` | #4E5A70 | #B4C0D6 |
| Borda de cartão e divisória | `--bd` | `line` | #CFD8E8 | #2C4470 |
| Borda de campo e botão (mín. 3:1) | `--bdi` | `ctl` | #7B89A6 | #6A82AE |
| Ação principal | `--acb` | `btn` | #1650E0 | #2F66F0 |
| Destaque do mês | `--hero` | `hero` | #0B1F3A | #1A3A6C |

Laranja #FF6A1F: o ponto de destino (marca, rota dos PDFs). Botões de ação (Registrar, +) usam o laranja-ação #C94509 (`--acao`, `acao`) com texto branco em negrito, contraste 4,8:1.

## Espaçamento

4 (`--s1`), 8 (`--s2`), 12 (`--s3`), 16 (`--s4`), 24 (`--s5`).
Margem da tela e respiro interno do cartão: 16. Entre itens de um cartão: 12. Entre rótulo e campo: 4.

## Tipografia

Space Grotesk (títulos e valores), Inter (interface), IBM Plex Mono (estado e dados).
Menu: 12. Mínimo: 11, só no calendário.

## Componentes

| Componente | Variantes | Estados |
|---|---|---|
| Botão | primário, ação (laranja), secundário, perigo | pressionado, desativado, foco (web) |
| Campo | texto, número, seleção | foco, erro, só leitura |
| Chip | empresa | selecionado |
| Cartão | comum, destaque, alerta | |
| Meta do motorista (barra e anel) | vermelho até 1/3, amarelo até 2/3, azul até bater, verde com a meta batida | `CALC.faixaMeta`; tokens `--fm1..4` no cartão e `--fh1..4` no destaque. Percentual sempre escrito e "Meta batida" em texto: a cor nunca informa sozinha |
| Abertura do app | animada, parada (animações desligadas no aparelho), demorada (20 s, com Cancelar) | o foguete acende a chama, percorre o S e entrega no ponto, que fica verde com um check. Volta de 2,4 s; o app espera só a primeira entrega (1,5 s). Começa igual à tela de abertura do Android: mudou `imageWidth` no `app.json`, ajuste `LADO` em `abertura.tsx` |
| Filtros | recolhido, aberto | resume o que está filtrado mesmo fechado |
| Números do cartão de dia | quatro por linha; três com paradas ou bônus, tela estreita ou letra grande | |
| Menu inferior | motorista, gestor | ativo (ícone preenchido) |

Alvo de toque: 44 no mínimo nas ações do celular.

## Pendências

- A faixa de dias do computador tem alvos estreitos (16 px de largura).
- Espaçamentos antigos fora da escala ainda existem em telas secundárias da web.
- O app não tem seletor de tema: segue o aparelho, lido na abertura.
