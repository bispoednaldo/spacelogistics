# Space Logistics: arquitetura

```
Navegador (web/public) ─┐
                        ├─> Cloudflare Access ─> Pages Functions (/api) ─> D1 "spacelogistics"
App Expo (app/) ────────┘      código por e-mail      web/server
```

- Raiz do repositório = raiz do Pages (`wrangler.toml` e `functions/`).
- O Access autentica; a API valida o token em toda chamada e decide o perfil pela tabela de usuários.
- Sem rede, web e app guardam os lançamentos no aparelho e enviam depois.
- Despesas ficam só no aparelho.

## Escolhas e custos

| Escolha | Ganho | Custo |
|---|---|---|
| Pages + D1 | sem servidor para manter, plano gratuito | um banco só; restauração pelo Time Travel |
| Access para login | sem senhas no sistema | configuração no painel, fora do repositório |
| Despesas locais | privacidade | perdem-se se o aparelho for perdido sem backup |

## Riscos e próximos passos

1. Endereços de prévia (`*.spacelogistics.pages.dev`) ficam fora do Access. A API recusa chamadas sem token, mas vale incluir o curinga no aplicativo do Access.
2. Não há cópia automática do banco além do Time Travel.
3. Nada avisa quando a API falha em produção.
4. Login do app ainda não testado em celular real.
