# Space Logistics: guia para quem mexe no código

Leia antes: `ARQUITETURA.md`, `DESIGN-SYSTEM.md`, `web/NOTIFICACOES.md`. O que falta fazer está em `TASKS.md`.

## Regras do negócio

- Despesas ficam só no aparelho do motorista. Não vão ao servidor, à IA nem ao gestor.
- Não há controle de custo operacional nem de pontualidade.
- O mesmo motorista pode fazer mais de uma rota no dia. Rota sem nome vira "Rota A", "Rota B"…
- Dias não trabalhados aparecem em % do mês. Horas aparecem como duração (1h45min).
- Nos relatórios, a coluna Ganho é pacotes x valor + valor fixo, **sem o bônus**, e a coluna Bônus vem logo depois. Líquido = ganho + bônus − despesas.
- Cada empresa tem a sua regra de pagamento: por semana, quinzena, mês ou outro intervalo de dias. O formato (`pag`, `pg1`, `pg2`) e a conta estão em `calc.js`. Não presuma quinzena.
- A baixa é por motorista, empresa e período, e cobre dias: mudar a regra não reabre o que já foi pago. As baixas antigas, da quinzena inteira, continuam valendo.
- Pagamento só vira pendência quando chega o dia de pagar pela regra da empresa. Sem data cadastrada, quando o período fecha. O resto fica em Pagamentos, em "A vencer".
- Só o gestor vê "Atrasado"; o motorista vê "Estava previsto para…".
- Às 6h, sem lançamento na véspera, ninguém é avisado. Exceção: o gestor recebe o fechamento da semana ou da quinzena.
- Notificação aparece na tela bloqueada: nunca leva valor em dinheiro.

## IA

- Não é chat. Lê, analisa e entrega alertas: **Harpia** (gestor), **Muriqui** (motorista) e **Maestro** (revisor).
- Português falado do Brasil, sem provérbio nem frase feita. Todo número vem do sistema, e o código confere.
- O desempenho do motorista junta sempre quatro pontos: dias trabalhados, pacotes entregues, insucessos e taxa de sucesso, dos últimos 7 dias contra a média das semanas anteriores em que ele rodou. Rodar menos dias não é desempenho ruim. A conta está em `ALERTAS.desempenho`.
- Nome de motorista nunca vai para a IA. Dia sem lançamento também não.

## Interface

- Ícones: só Bootstrap Icons. Nada de seta, "+" ou emoji digitado.
- Cores e espaços vêm dos tokens. `web/tests/tokens.test.mjs` falha se web e app divergirem.
- Alvo de toque de 44 no mínimo.

## Envio de lançamentos (não quebrar)

Todo lançamento é gravado no aparelho antes de ir para a rede e só sai da fila quando o servidor responde.
Cada item tem um número (`q`). Nunca use a posição na fila depois de um `await`: a fila pode ter mudado.
Web: `web/public/js/base.js`. App: `app/src/api.ts`.

## Antes de publicar

1. `web/public/lib/{calc,alertas}.js` iguais a `app/src/{calc,alertas}.js`.
2. `WEB_VERSAO` em `base.js` igual ao `V` de `sw.js`; mudou o app, suba a versão em `app.json`, `package.json` e `package-lock.json`.
3. Mudou tabela: `web/server/esquema.js`, `web/schema.sql` e uma migração nova.
4. `cd web/tests && npm install`, rode cada `*.test.mjs` com `node --experimental-sqlite` e os três `.py`. No app, `npx tsc --noEmit` e `tests/*.test.mjs`.
5. O repositório é público: nenhum segredo nem dado de motorista aqui.
