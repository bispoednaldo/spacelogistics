# Notificações

Duas vias, as duas sem custo:

- **Navegador** (web): Web Push, enviado direto pelo Cloudflare. Não precisa configurar nada.
- **App Android**: Firebase Cloud Messaging, plano gratuito Spark. Precisa dos passos abaixo, uma única vez.

O lembrete de lançar o dia é agendado no próprio celular e não usa servidor nem Firebase.

## Ligar o app Android

1. Em console.firebase.google.com, crie um projeto (sem Google Analytics, plano Spark).
2. Adicione um app Android com o pacote `br.com.spacelogistics.entregas` e baixe o `google-services.json`.
3. No GitHub, em Settings > Secrets and variables > Actions, crie o segredo `GOOGLE_SERVICES_JSON` com o conteúdo desse arquivo.
4. No Firebase, em Configurações do projeto > Contas de serviço, gere uma nova chave privada (outro arquivo JSON).
5. No Cloudflare, no projeto do Pages, em Settings > Variables and Secrets, crie o **segredo** `FCM_CONTA` com o conteúdo desse segundo arquivo.
6. Gere uma nova versão do app (Actions > APK Android > Run workflow) e publique de novo a web para o segredo valer.

O arquivo do passo 4 dá acesso de envio: não vai para o repositório nem para conversas.

## O que é enviado

| Quando | Quem recebe |
|---|---|
| Motorista pede para editar um dia | Gestores |
| Gestor libera ou recusa o pedido | O motorista |
| Quinzena marcada como paga | O motorista |

Os avisos não trazem valores em dinheiro, porque aparecem na tela bloqueada. Se o envio falhar, a ação continua valendo.
