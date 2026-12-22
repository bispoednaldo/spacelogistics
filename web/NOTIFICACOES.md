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
| Todo dia às 6h: resumo do dia anterior | Gestores |
| Às 6h, se bateu recorde no dia anterior ou, na segunda, se a taxa subiu | O motorista |

Os avisos não trazem valores em dinheiro, porque aparecem na tela bloqueada. Se o envio falhar, a ação continua valendo.

## Resumo das 6h

Sai do Worker `spacelogistics-agenda` (pasta `agenda/`), porque o Pages não tem agendador. Roda às 9h UTC, usa o mesmo banco e precisa do próprio segredo `FCM_CONTA` para avisar o app Android; sem ele, só o navegador recebe. Repetir a execução no mesmo dia não envia de novo.

## Alertas e IA

`web/public/lib/alertas.js` (igual a `app/src/alertas.js`) calcula e decide o que avisar. A IA (Workers AI, cota gratuita) só reescreve o contexto e a sugestão, depois da resposta do servidor, sem receber o nome do motorista. Texto com número que não está nos dados é descartado e vale o texto padrão. Limite: 60 textos por dia. As despesas do motorista nunca saem do aparelho: os alertas sobre elas são calculados lá.

Três agentes em `web/server/ia.js`: **Shidō** (mestre estrategista) escreve para o gestor, **Michi** (mestre de estrada) escreve para o motorista e o **Maestro** revisa os dois sem apagar a voz deles. A voz é inspirada nos mentores de mangá e anime, sem citar nem imitar personagem. O código lista os problemas que enxerga (número fora dos dados, causa dada como certa, diferença inventada, pressa), o Maestro corrige em até duas voltas e o código confere de novo. Reprovado, sem resposta ou ainda com problema: sai o texto padrão.
