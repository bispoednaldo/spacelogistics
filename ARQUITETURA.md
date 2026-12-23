# Space Logistics: arquitetura

```
Navegador (web/public) ─┐
                        ├─> Cloudflare Access ─> Pages Functions (/api) ─> D1 "spacelogistics"
App Expo (app/) ────────┘      código por e-mail      web/server
```

- Raiz do repositório = raiz do Pages (`wrangler.toml` e `functions/`).
- O Access autentica; a API valida o token em toda chamada e decide o perfil pela tabela de usuários.
- Todo lançamento entra numa fila no aparelho antes de ir para a rede e só sai com a resposta do servidor. Cada item tem um número, então a fila pode mudar durante um envio sem perder nada.
- O Worker `spacelogistics-agenda` roda às 6h: primeiro envia todos os avisos, depois pede os textos à IA. Uma IA lenta não atrasa aviso de ninguém.
- Despesas ficam só no aparelho.

## Escolhas e custos

| Escolha | Ganho | Custo |
|---|---|---|
| Pages + D1 | sem servidor para manter, plano gratuito | um banco só; restauração pelo Time Travel |
| Access para login | sem senhas no sistema | configuração no painel, fora do repositório |
| Despesas locais | privacidade | perdem-se se o aparelho for perdido sem backup |

## Riscos e próximos passos

1. Endereços de prévia (`*.spacelogistics.pages.dev`) ficam fora do Access. A API recusa chamadas sem token, mas vale incluir o curinga no aplicativo do Access.
2. Não há cópia automática do banco além do Time Travel. O backup manual restaura arquivos de até 40 MB.
3. Nada avisa quando a API falha em produção.
4. Login do app ainda não testado em celular real.
