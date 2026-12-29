# Notificações

Duas vias, as duas sem custo:

- **Navegador** (web): Web Push, enviado direto pelo Cloudflare. Não precisa configurar nada.
- **App Android**: Firebase Cloud Messaging, plano gratuito Spark. Precisa dos passos abaixo, uma única vez.

O lembrete de lançar o dia é agendado no próprio celular e não usa servidor nem Firebase.

## Ligar o app Android

1. Em console.firebase.google.com, crie um projeto (sem Google Analytics, plano Spark).
2. Adicione um app Android com o pacote `br.com.spacelogistics.entregas`, baixe o `google-services.json` e coloque em `app/google-services.json`. Ele só identifica o app (vai dentro do APK) e pode ficar no repositório. O segredo `GOOGLE_SERVICES_JSON` do GitHub, se existir, tem prioridade. (Já feito.)
3. No Firebase, em Configurações do projeto > Contas de serviço, gere uma nova chave privada (outro arquivo JSON).
4. No Cloudflare, no projeto do Pages, em Settings > Variables and Secrets, crie o **segredo** `FCM_CONTA` com o conteúdo desse segundo arquivo.
5. Gere uma nova versão do app (Actions > APK Android > Run workflow) e publique de novo a web para o segredo valer.

O arquivo do passo 3 dá acesso de envio: não vai para o repositório nem para conversas.

## O que é enviado

| Quando | Quem recebe |
|---|---|
| Motorista pede para editar um dia | Gestores |
| Gestor libera ou recusa o pedido | O motorista |
| Quinzena marcada como paga | O motorista |
| Gestor envia uma mensagem na tela Alertas | Os motoristas escolhidos (o texto aparece na notificação) |
| Todo dia às 6h: resumo do dia anterior | Gestores |
| Às 6h, se bateu recorde no dia anterior ou, na segunda, se a taxa subiu | O motorista |

Os avisos automáticos não trazem valores em dinheiro, porque aparecem na tela bloqueada. Se o envio falhar, a ação continua valendo.

## Resumo das 6h

Sai do Worker `spacelogistics-agenda` (pasta `agenda/`), porque o Pages não tem agendador. Roda às 9h UTC, usa o mesmo banco e precisa do próprio segredo `FCM_CONTA` para avisar o app Android; sem ele, só o navegador recebe. Repetir a execução no mesmo dia não envia de novo. Se ninguém lançou o dia anterior, nenhuma notificação sai. Exceção para o gestor: na segunda e nos dias 1 e 16, se houve lançamento no período, vai só o fechamento da semana ou da quinzena.

## Alertas e IA

`web/public/lib/alertas.js` (igual a `app/src/alertas.js`) calcula e decide o que avisar. A IA (Workers AI, cota gratuita) só reescreve o contexto e a sugestão, depois da resposta do servidor, sem receber o nome do motorista. Texto com número que não está nos dados é descartado e vale o texto padrão. Limite: 60 textos por dia. As despesas do motorista nunca saem do aparelho: os alertas sobre elas são calculados lá.

A análise da semana de cada motorista (`ALERTAS.desempenho`) junta dias trabalhados, pacotes entregues, insucessos e taxa de sucesso. O sistema diz o que subiu e o que caiu; a IA só interpreta, e o código recusa o texto que inverter isso.

Em `web/server/ia.js`, dois agentes que escrevem e um que revisa, em português falado do Brasil: a **Harpia** escreve para o gestor, o **Muriqui** escreve para o motorista e o **Maestro** revisa os dois. Sem provérbio, metáfora, frase de efeito ou palavra de relatório.

1. O autor escreve. Se o código achar problema (número fora dos dados, repetição do que já está na tela, frase feita, causa dada como certa, pressa), o próprio autor tenta de novo.
2. O Maestro procura erro de número, invenção, causa, sugestão, respeito ou segurança. Mexida só de gosto é ignorada, para ele não formalizar o texto.
3. O código confere de novo. Reprovado, sem resposta ou ainda com problema: sai o texto padrão.

O agendador é publicado sozinho a cada mudança em `agenda/`, `web/server/` ou `web/public/lib/` (Workers Builds, gatilho "Publicar agendador"). O segredo `FCM_CONTA` dele não muda com as publicações.
