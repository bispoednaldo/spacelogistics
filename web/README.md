# Gestão de Entregas — Cloudflare Pages + D1 + Zero Trust

Versão **gestor** e versão **motorista** no mesmo app. O Zero Trust (Access) só **autentica** (confirma o e-mail de quem entra).
**Quem pode usar o app, e com qual perfil, é controlado dentro do app**, em *Configurações › Usuários* (você não precisa incluir ninguém na equipe do Zero Trust).

| | Gestor | Motorista |
|---|---|---|
| Resumo, Dias, Relatórios | de todos os motoristas | só os próprios |
| Lançar / editar dias | para qualquer motorista | só os próprios, só nas empresas liberadas |
| Empresas, metas, bônus, valores | cria e edita | vê só as suas empresas (sem metas) |
| Usuários, backup | sim | não |
| Relatório "Por motorista" | sim | não |

Um mesmo usuário pode ser **gestor e motorista** ao mesmo tempo.

## Como funciona o login

1. O Access exige login (código por e-mail) antes de qualquer página ou chamada `/api`.
2. O Access anexa a cada requisição um token assinado (`Cf-Access-Jwt-Assertion`).
3. A API (`functions/api/[[path]].js`) **valida a assinatura, o `aud`, o `iss` e a validade** do token e lê o e-mail.
4. Esse e-mail é procurado na tabela `usuarios` do D1. Não achou: tela "Acesso não liberado". Achou: abre como gestor e/ou motorista.

## Passo a passo

Você precisa de uma conta Cloudflare e do Node.js 18+ no computador (para o `wrangler`). Rode os comandos na **raiz do repositório** (onde está o `wrangler.toml`), não dentro de `web/`.

### 1. Banco de dados D1
```bash
npx wrangler login
npx wrangler d1 create spacelogistics
```
Se o banco `spacelogistics` já foi criado com as tabelas e o `database_id` já está no `wrangler.toml`, pule para o passo 2. Caso contrário, copie o `database_id` mostrado e cole em `wrangler.toml`, e crie as tabelas:
```bash
npx wrangler d1 execute spacelogistics --remote --file=web/schema.sql
```

### 2. Publicar no Cloudflare Pages
- **Pelo Git (recomendado):** *Workers & Pages › Create › Pages › Connect to Git*. Use estas configurações:
  - **Diretório raiz (Root directory): vazio** (a raiz do repositório, onde está o `wrangler.toml`);
  - **Comando de build: vazio**;
  - **Pasta de saída (Build output directory): `web/public`**.
  O Pages lê o `wrangler.toml` e a pasta `functions/` (a API). Cada push publica sozinho. Se aparecer "Wrangler configuration ... not valid", confira se o `wrangler.toml` tem `pages_build_output_dir = "web/public"`.
- **Pelo computador:** `npx wrangler login`, `npx wrangler pages project create spacelogistics --production-branch main` e `npx wrangler pages deploy` (na raiz do repositório).

Depois de criar o projeto, em *Settings › Variables and Secrets* (ambientes Production e Preview):
- **Segredos (tipo Secret):** `TEAM_DOMAIN` (ex.: `SUA-EQUIPE.cloudflareaccess.com`, sem `https://`), `POLICY_AUD` (a *Application Audience Tag*, vista no passo 3) e `GESTOR_INICIAL` (**o seu e-mail**; só vale na primeira instalação, com o banco sem gestor: o primeiro acesso com ele vira gestor). Não grave e-mails nem chaves no repositório. Se o `wrangler.toml` também definir `TEAM_DOMAIN` ou `POLICY_AUD` em `[vars]`, retire essas linhas de lá, senão o valor do arquivo é o que vale.
- **Binding do banco (*Settings › Bindings*):** `DB` apontando para o banco D1 `spacelogistics` (o `wrangler.toml` já declara; confira que aparece no painel).
- Faça um novo deploy depois de mudar variáveis. Sem `TEAM_DOMAIN`/`POLICY_AUD` a API responde 500 `access_nao_configurado` e o app mostra esse código na tela.

### 3. Zero Trust (Access) — só para autenticar
1. Painel Cloudflare › **Zero Trust › Settings › Authentication**: deixe ativo o método **One-time PIN**.
2. **Access › Applications › Add an application › Self-hosted**. Domínio: o endereço do Pages (`NOME.pages.dev`). Para proteger também as versões de teste, adicione `*.NOME.pages.dev`. Se usar domínio próprio, adicione-o também.
3. Política: **Action = Allow**, regra **Include = Everyone**: qualquer pessoa consegue *entrar com o e-mail dela*, e o app decide quem tem acesso pela lista de usuários. Não cadastre ninguém na equipe do Zero Trust.
   **Se você restringir a política a e-mails específicos** (Include = Emails ou domínio), ela precisa permitir **os e-mails de todos os motoristas e gestores**. Quem não passa pela política nem chega ao app: o login não é reconhecido e o app mostra "Seu login não foi reconhecido por este endereço". Ao cadastrar um motorista novo, inclua o e-mail dele na política também.
4. Em **Session duration** escolha algo longo (1 mês) para o motorista não entrar toda hora no celular.
5. Copie a **Application Audience (AUD) Tag** da aplicação. O **Team domain** é `SUA-EQUIPE.cloudflareaccess.com`.
6. Cadastre `TEAM_DOMAIN` e `POLICY_AUD` como segredos do Pages (passo 2) e publique de novo (novo commit ou `npx wrangler pages deploy`).

### 4. Primeiro uso
1. Abra o endereço, digite o e-mail de `GESTOR_INICIAL` e o código que chegar por e-mail.
2. *Configurações › Empresas*: cadastre empresas, valores, bônus e metas.
3. *Configurações › Usuários*: adicione cada motorista (e-mail, nome, veículo, placa e **pelo menos uma empresa**). Pode adicionar outros gestores.
4. Avise o motorista para abrir o endereço, entrar com **o e-mail cadastrado** e instalar o app (Chrome › Instalar app / Adicionar à tela inicial).
5. Dados do app antigo: *Configurações › Backup › Importar*, escolhendo o motorista que receberá os registros.

Para tirar o acesso de alguém, **desative** o usuário (mantém os registros). Só dá para **excluir** usuários sem registros.

## Teste local (opcional)
```bash
cp web/.dev.vars.exemplo .dev.vars        # DEV_EMAIL = e-mail com o qual você quer "entrar"
npx wrangler d1 execute spacelogistics --local --file=web/schema.sql
npx wrangler pages dev
```
`DEV_EMAIL` só vale quando o endereço é `localhost`; em produção é ignorado. Não envie `.dev.vars` para lugar nenhum.

## Pontos de atenção
- **Cálculo de bônus no aparelho:** o ganho do dia é calculado no app e a API valida formato, dono, empresa liberada e limites, mas **não recalcula** os valores. Um motorista técnico poderia enviar um ganho diferente do que as regras dariam. O botão *Recalcular bônus dos dias já lançados* (Empresas › Bonificação) refaz o cálculo pelas regras atuais.
- **Sem internet:** o app abre com a última cópia dos dados, e o que o motorista lançar fica pendente neste aparelho e é enviado quando a conexão volta (aparece em *Conta*). Se a sessão do Access vencer, uma tela pede para entrar de novo, sem perder o que está pendente.
- **Backup:** faça um backup de vez em quando em *Configurações › Backup* (restaura por e-mail). O D1 também tem *Time Travel* para voltar o banco no tempo.
- **Plano gratuito:** a API usa grupos de até 40 comandos em importações, por causa do limite de consultas por requisição.
- **Testes:** o código passa em testes locais (D1 simulado, tokens de teste do Access e navegador automatizado); o teste de uso real no Cloudflare com motoristas é o passo seguinte.

## Arquivos
```
public/            app: index.html (só a estrutura), app.css, js/ (base, dados, telas, form, config, relatorios), lib/, sw.js, manifest, ícones
                   (PDF/Excel só são baixados na primeira exportação)
functions/api/     entrada da API (Pages Functions)
server/api.js      regras da API: validação do token, perfis, usuários, dias, backup
schema.sql         tabelas do D1
../wrangler.toml   (na raiz do repositório) bindings e pasta de saída
```

## Testes (opcional, rodam no seu computador)

```
cd tests && npm install && npm test
```

Precisa do Node 22 ou mais novo. A pasta `tests/` não é usada pelo Cloudflare Pages.


## Recursos de controle (gestor)

- **Ganhos recalculados no servidor:** o cálculo de horas, bônus e ganho fica em `public/lib/calc.js`, o mesmo arquivo usado pelo app e pela API. O motorista não altera preço por pacote, valor fixo nem bônus manual; esses valores vêm da empresa (o gestor pode ajustar por dia).
- **Histórico de edições:** *Configurações › Histórico* mostra quem alterou o quê e quando (dias, empresas, usuários, fechamento, liberações, backups). Cada dia também tem o seu histórico no formulário.
- **Fechamento de mês:** *Configurações › Fechamento*. Com o mês fechado, o motorista não inclui, edita nem exclui dias dele. O gestor libera por dia, semana (domingo a sábado) ou mês, para um motorista ou todos. A liberação vale por 7 dias e pode ser revogada.
- **Carga de 90 dias:** o app abre com os últimos 90 dias. Meses mais antigos são buscados quando escolhidos em *Dias* ou *Relatórios*. O backup baixado inclui tudo.
- **Tema:** *Conta › Tema* (Claro, Escuro ou Automático), guardado no aparelho.
- **CSP:** a política de conteúdo está em `public/_headers`. Se você incluir scripts de outros endereços no app, é preciso liberá-los ali.

As tabelas `auditoria`, `fechamentos` e `liberacoes` são criadas sozinhas pela API (`CREATE TABLE IF NOT EXISTS`).

## Resumo do gestor: ranking e atalhos de empresa

- **Ranking de motoristas** (só gestor): três visões no mesmo gráfico — Taxa de sucesso, Pacotes entregues e Insucessos. Em Insucessos, quem tem menos fica em primeiro. A marca vertical na visão de taxa é a meta de sucesso da(s) empresa(s) do motorista. A visão escolhida fica guardada no aparelho.
- **Atalhos de empresa:** até 5 botões acima do Resumo. O gestor escolhe quais pelo botão de ajustes (ao lado dos atalhos); sem escolha, valem as 5 primeiras empresas. Ao tocar numa empresa, o Resumo mostra só ela (ganho **bruto**, porque despesas são lançadas por dia e não por empresa). "Geral" volta à visão completa. A escolha dos atalhos vale por aparelho. Com uma única empresa cadastrada, os atalhos não aparecem.
- **Ícones:** o app usa ícones SVG embutidos (sprite no `index.html`), sem emojis. Para trocar um ícone, edite o `<symbol id="i-...">` correspondente.
- **Mobile:** botões e campos com pelo menos 44 px, campos com fonte de 16 px (evita zoom no iPhone), cabeçalho fixo, formulário em folha inferior no celular e respeito às áreas seguras (notch e barra de gestos).

## Despesas: exclusivas do motorista (só no aparelho)

- As despesas **nunca são enviadas ao servidor nem gravadas no D1**. Ficam no `localStorage` do aparelho do motorista (chave `entregas_desp_<id>`) e entram só no líquido e nos relatórios pessoais dele.
- O servidor ignora qualquer despesa recebida (`desp: []`, `dep: 0`) e remove despesas de registros antigos em todas as leituras (boot, `/api/dias`, backup, histórico de edições).
- O **gestor vê apenas o ganho bruto** (pacotes, valor fixo e bônus): Resumo, Dias, PDF, XLSX, CSV e cópia de dados não têm despesas nem líquido.
- Quem é **gestor e motorista** ao mesmo tempo alterna em Conta → "Modo de uso". No modo Motorista vê só os próprios dias e registra despesas.
- Conta → "Despesas deste aparelho": baixar/restaurar backup das despesas (JSON). Trocar de aparelho ou limpar os dados do navegador apaga as despesas locais, por isso o backup.
- Backup antigo (v2) com despesas: elas só são importadas quando o motorista escolhido é o próprio usuário logado, e ficam apenas no aparelho.
- O D1 de produção foi conferido: não havia despesas gravadas, então não foi necessária migração.

## Novo layout (barra de abas)

- **Navegação:** barra inferior (Início, Dias, "+" Registrar, Relatórios, Meta para o motorista / Config. para o gestor). **Conta** fica no botão redondo do cabeçalho.
- **Início:** seletor de mês em largura total; motorista com cartão escuro (anel de meta, líquido, bruto − despesas), cartão "Hoje" e donut de despesas (só neste aparelho).
- **Meta (motorista):** meta mensal em R$ e meta de pacotes (semanal/mensal), salvas apenas no aparelho.
- **Gestor:** "Ganho no mês" com comparativo contra o mesmo período do mês anterior, cartão "Precisa de atenção" (claro #FFEB9C/#9C5700; escuro #3A2E0B/#F5C451), rankings de motoristas e de empresas em blocos separados.
- **Evolução removida:** o gráfico "Ganho por dia e taxa de sucesso" (gestor) absorveu a Evolução (rodapé com melhor/pior dia ou semana e média). O calendário existe só no Início do motorista; novos blocos: "Comparação com {mês anterior}" e "Dias não trabalhados".
- **Comparativo:** os cartões "Ganho no mês" (gestor) e "Líquido no mês" (motorista) comparam com o mesmo período do mês anterior; o app carrega o mês anterior automaticamente.
- **Registro do dia:** o campo Km foi substituído por **Paradas**; indicadores "por km" viraram "por parada" (valores antigos de km continuam guardados).
- **Fonte:** Inter (variável, licença OFL) embutida em `public/fonts/` e carregada via `@font-face`, sem depender do Google Fonts (CSP `font-src 'self'`).
- **Números:** valores em R$ e percentuais sempre com duas casas decimais.

## Banco de dados em tabelas e colunas
- `empresas` (nome, valor por pacote, valor fixo, metas) e `empresa_regras` (bonificações); `usuario_empresas` liga motorista a empresa.
- `dias` guarda os totais do dia em **colunas** (pacotes, insucessos, paradas, km, horas, início, término, bônus, ganho…); `dia_rotas` e `dia_bonus` guardam as rotas e os bônus de cada dia. Não há JSON nessas tabelas e despesas nunca são gravadas.
- Migração automática: na primeira requisição depois do deploy, a API detecta o banco antigo (dias com coluna `json`, empresas em `config`) e converte tudo em uma transação. A cópia antiga fica em `dias_legado_json` (e `config`) até você apagar. `schema.sql` é gerado de `server/esquema.js` e serve para criar um banco do zero.
- O campo "Observações" do registro do dia foi removido.

## Gestor: barra e seções
- Barra: Início, **Motorista**, +, **Empresas**, Mais. "Dias" e "Relatórios" ficam em Mais.
- Motorista: ganho do mês com comparativo, KPIs completos, comparação com a equipe, evolução (Diário/Semanal), por empresa e destaques.
- Empresas: ganho com comparativo, KPIs, meta de ganhos, evolução, ranking e desempenho por motorista.
- Campos de valor e percentual são digitados com vírgula e exibidos com duas casas (2,50).

## Lançamento retroativo, top 5 e destaques
- **Retroativo:** o motorista só lança/edita o dia de hoje (e datas futuras). Dia anterior a hoje exige liberação do gestor (Configurações › Fechamento › Liberar edição: dia, semana ou mês; vale 7 dias). O servidor confere (`retroativo` / `mes_fechado`, horário de Brasília); o gestor nunca é bloqueado.
- **Banco:** a coluna `km` saiu da tabela `dias` (o km continua em `dia_rotas`). Bancos já migrados perdem a coluna sozinhos na primeira requisição (`ALTER TABLE dias DROP COLUMN km`).
- **Por empresa (motorista):** barra e % de contribuição de cada empresa para a receita líquida (proporcional ao ganho, pois despesas são do motorista).
- **Gestor:** rankings de motoristas e empresas mostram só o top 5, com cores distintas (sem vermelho); tocar no nome do motorista abre a seção Motorista; em Empresas, "Desempenho por motorista" tem um sub-bloco por motorista; "Destaques do mês" usa verde, azul e âmbar nos temas claro e escuro.

## Melhorias de robustez (v. atual)

- **Código separado**: HTML, CSS e scripts em arquivos próprios; a CSP agora é `script-src 'self'` (sem `unsafe-inline` em scripts).
- **Pedido de liberação**: em dia bloqueado o motorista toca em "Pedir liberação"; o gestor vê em Configurações › Fechamento e no painel de atenção, e libera ou recusa.
- **Alertas e projeção** no painel do gestor (abaixo da meta, sem registro, pedidos pendentes, liberações a vencer, projeção do mês).
- **"Hoje"** vem do relógio do servidor (Brasília), igual para front e API.
- **Manutenção automática**: liberações vencidas há 30 dias, pedidos resolvidos há 90 e auditoria com mais de 2 anos são apagados; índices extras no D1.
- **Observabilidade**: erros internos devolvem um código (`e` + 10 hex) também gravado no log do Worker; `GET /api/saude` (só gestor) mostra latência do banco, esquema e contagens.
- **Acessibilidade**: anúncio de troca de tela (aria-live), tabela alternativa para o gráfico de evolução, `prefers-reduced-motion`, esqueleto de carregamento e erro com "Tentar de novo".
- **Offline**: lançamentos feitos sem internet ficam em fila no aparelho e sobem sozinhos ao reconectar. Backup automático semanal das despesas (as 4 últimas cópias ficam só no aparelho, nada vai ao servidor); o arquivo de backup continua disponível em Relatórios.
- Testes novos: fluxo completo de liberação, estados de carregamento/erro, contraste WCAG dos temas (`tests/contraste.test.mjs`).
- **Painel desktop do gestor** (`public/desk.css` + `public/js/desktop.js`): o sistema identifica o equipamento (gestor em tela com 1100 px ou mais) e usa o layout **Híbrido**, ponto de encontro entre o celular e o desktop (mesma família de fontes, cores e blocos conhecidos, em outra organização). Todas as telas seguem a mesma linguagem: menu lateral claro (Início, Dias, Relatórios e grupo “Mais”) com status de conexão, modo gestor/motorista, tema (Claro/Escuro/Auto) e Sair no rodapé; barra superior com título, seletor (empresas no Início, motoristas ou empresas nas fichas, motoristas em Dias) e mês. Início: destaque escuro + indicadores, “Precisa de atenção” em lista, “Destaques do mês”, gráfico de ganho e taxa com meta e faixa de dias, rankings. Motorista e Empresas usam a mesma estrutura do Início; Dias é tabela com total; Relatórios em duas colunas; Configurações com seções à esquerda; Conta em cartões. Mesmos dados e cálculos do celular; motorista e telas abaixo de 1100 px continuam no layout móvel.

## Migrações do D1

O esquema também é criado em tempo de execução (`server/esquema.js`), então o app funciona sem nenhum passo manual.
A pasta `migrations/` guarda o mesmo esquema versionado para quem prefere aplicar à mão:

```
npx wrangler d1 migrations apply spacelogistics --remote   # rode na raiz do repositório (wrangler.toml: migrations_dir = web/migrations)
```

A migração `0002_indice_rotas_empresa.sql` cria o índice usado pelas telas de Empresas.

A migração `0003_meta_e_limites.sql` cria a tabela interna `meta` e **gatilhos** que recusam valores negativos em `dias`, `dia_rotas` e `empresas` (o SQLite não permite acrescentar `CHECK` a uma tabela existente; gatilhos são aditivos, idempotentes e não revalidam dados antigos). A API continua funcionando sem ela, mas os limites ficam só na API.

A migração `0004_meta_pessoal_e_pagamentos.sql` cria `metas_pessoais` e `pagamentos`, e a `0005_gatilhos_limites_idempotente.sql` cria os gatilhos de limites; a `0006_conferencias.sql` cria a tabela `conferencias`; a `0007_aparelhos.sql` cria a tabela `aparelhos`, das notificações; a `0008_alertas.sql` cria as tabelas dos alertas; a `0009_recados.sql` cria a tabela `recados`, das mensagens aos motoristas (todas aditivas e idempotentes); a `0010_dias_pagamento.sql` acrescenta `pg1` e `pg2` em `empresas`, e a `0011_regra_pagamento.sql`, a coluna `pag` e a tabela `pagamentos_empresa`. Estas duas **não são idempotentes**: se `PRAGMA table_info(empresas)` já mostrar as colunas, não as rode; registre com `INSERT INTO d1_migrations (name) VALUES ('0010_dias_pagamento.sql'),('0011_regra_pagamento.sql')`. A API faz tudo sozinha na primeira requisição (`VERSAO_ESQUEMA = 10`), então aplicar as migrações à mão é opcional. Para reverter os gatilhos: `DROP TRIGGER IF EXISTS` em `trg_dias_limites_i`, `trg_dias_limites_u`, `trg_rotas_limites_i`, `trg_rotas_limites_u`, `trg_empresas_limites_i` e `trg_empresas_limites_u`.

## Pagamentos por empresa

- Cada empresa tem a regra em `pag`: `null` (quinzenal, com `pg1` e `pg2`), `{t:'sem',fecha,dia,mais}`, `{t:'mes',fecha,dia}` ou `{t:'dias',cada,ini,apos}`. Significado de cada campo em `public/lib/calc.js`.
- **`PUT /api/pagamentos/empresa`** `{ pago, itens: [{ mot, emp, ini, fim, valor? }] }` (gestor, até 100, tudo ou nada). O boot traz `pagEmp` com essas baixas.
- `PUT /api/pagamentos` e `/pagamentos/lote` (quinzena inteira) seguem para os apps antigos e para desfazer baixas antigas.

## Meta pessoal e pagamentos por quinzena

- **`GET /api/boot`** traz `metaPessoal: { mes, pt, pv } | null` (só a do próprio usuário, motorista ou gestor) e `pagamentos: [{ mot, mes, q, valor, em, por }]` (gestor: todos dos últimos 7 meses, do mês atual para trás; motorista: só os seus, sem limite de meses). `valor` é `null` quando não foi informado.
- **`PUT /api/meta-pessoal`** `{ mes, pt, pv }` grava a meta do próprio usuário e devolve `{ ok, mes, pt, pv }`. `mes` = líquido mensal em R$ (0 a 1.000.000, 2 casas), `pt` = `sem` ou `mes` (ausente = `sem`), `pv` = pacotes (0 a 100.000, inteiro). Erros: 400 `valor_implausivel` (`campo`, `msg`), 400 `periodo_invalido` (`pt`), 400 `meta_invalida` (valor não numérico). Não é auditada.
- **`PUT /api/pagamentos`** (só gestor, senão 403 `so_gestor`) `{ mot, mes: 'AAAA-MM', q: 1|2, pago: true|false, valor? }`. `pago:true` grava (ou atualiza o `valor`, 0 a 1.000.000); repetir sem `valor` não muda nada; `pago:false` apaga (repetir é inofensivo). Devolve `{ ok, pagamentos }` com a lista daquele motorista e mês. Erros: 400 `mes_invalido`, `quinzena_invalida`, `pago_invalido`, `mes_futuro`, `motorista_inexistente`, `valor_invalido`, `valor_implausivel`. Cada mudança real entra na auditoria (ação `pagamento`, com antes/depois).
- **Backup v3**: `GET /api/backup` inclui `pagamentos: [{ email, mes, q, valor, em, por }]` (`por` = e-mail de quem marcou); `POST /api/backup` restaura por upsert (não apaga os ausentes) e responde `pagamentos: { restaurados, ignorados }`. Linhas com e-mail desconhecido, mês, quinzena ou valor inválidos são ignoradas.
- Excluir um usuário remove também a meta e os pagamentos dele.

## Backup, alertas e testes

- **Banco (D1):** o D1 mantém histórico para restauração por ponto no tempo (Time Travel, últimos 30 dias). Para voltar o banco a um instante anterior: `npx wrangler d1 time-travel restore spacelogistics --timestamp=<AAAA-MM-DDThh:mm:ssZ>`. Não há agendador no Pages, então não existe backup automático em arquivo; para guardar uma cópia, use Configurações › Backup.
- **Alertas:** aparecem dentro do app (Início do gestor): taxa abaixo da meta, motorista que deixou de lançar dias em que costuma trabalhar, taxa abaixo da meta por 3 dias seguidos e meta de ganhos em risco. Envio por e-mail exigiria um Worker separado com Cron Trigger e não foi feito.
- **Projeção do mês:** soma o que já entrou aos dias que cada motorista costuma trabalhar (padrão das últimas 8 semanas); sem uma semana de histórico, não aparece.
- **Mudança de data:** `PUT /api/dias/:motorista/:data?de=AAAA-MM-DD` grava o novo dia e apaga o antigo na mesma transação.
- **Fechamento do mês:** "Fechar mês" mostra primeiro uma conferência (lacunas de registro, insucessos fora do normal, pedidos pendentes).
- **Testes:** `node tests/*.test.mjs` (inclui `css_colisao`), `python3 tests/csp_navegador.py`, `python3 tests/desktop_navegador.py` e `python3 tests/visual.py` (regressão visual; use `--update` depois de conferir uma mudança de aparência).

## Endurecimento da API (esta versão)
- **Restauração de backup (v3):** os dias passam pelo mesmo cálculo da gravação ao vivo (`cleanDia`: horas, bônus e ganho refeitos com as regras atuais; o ganho do arquivo não vale). Dias de **mês fechado são ignorados** e listados (`meses_fechados`, `dias_fechados`); cada dia regravado audita o "antes" (histórico, ação `backup`); dia igual ao do banco não é regravado (`inalterados`); dia alterado por outra pessoa durante a restauração **não é sobrescrito** (`conflitos`); dia fora dos tetos vai para `invalidos` com a mensagem. **Mudança de comportamento:** a restauração v3 só **adiciona/atualiza** empresas do arquivo; empresas (e vínculos usuário-empresa) que não estão no arquivo **não são mais apagadas**. A importação v2 também ignora mês fechado e usa a guarda de versão.
- **Recalcular:** processa mês a mês, em lotes de até 25 dias, com guarda de versão por dia (`conflitos` = alterado no meio do caminho, mantido). Mês fechado segue só contado (`preservados`). Resposta: `{ ok, alterados, preservados, conflitos, invalidos }`.
- **Config com versão (opcional):** `GET /api/boot` traz `cv`; `PUT /api/config` aceita `If-Match: <cv>` (com ou sem aspas, ou `*`) e devolve **409 `conflito_config`** (`atual`, `v`) se a config mudou. Sem o cabeçalho grava como sempre. A resposta traz `v` (nova versão).
- **Tetos de plausibilidade (400 `valor_implausivel`, com `campo` e `msg`):** por rota, pacotes/insucessos/paradas até 5000, km até 2000, preço por pacote e valor fixo de 0 a 1000, bônus extra até ±50000, paradas não podem superar pacotes (entregues + insucessos). Config: sem negativos; preço/fixo até 1000, meta de sucesso até 100, meta de ganhos até 1 milhão, regras com valor até 100000 (por pacote, até 1000). Negativos nos campos do dia seguem virando 0.
- **Ganho e bônus em centavos:** gravados com 2 casas (arredondados na API; `calc.js` não mudou).
- **Admin:** a auditoria agora vai **no mesmo lote** da alteração (usuários, config, restauração); e-mail duplicado em corrida vira **409** `email_ja_cadastrado`; `POST /api/liberacoes` é idempotente (a mesma liberação ainda vigente é reaproveitada e devolve `repetido: true`); pedido de liberação repetido devolve o pedido aberto.
- **Retenção:** uma só regra, na manutenção horária: auditoria com mais de **730 dias**.
- **Esquema:** a versão aplicada fica em `meta`; com a versão em dia, a API não executa DDL nem `PRAGMA` por requisição.
- **JWKS do Access:** busca com limite de 3 s, cache negativo de 60 s por `kid` desconhecido, busca forçada no máximo a cada 10 s, e cabeçalho malformado (alg, kid) é recusado antes de qualquer busca. Se a Cloudflare ficar lenta, valem as chaves já guardadas.
- **Cabeçalhos:** `_headers` agora envia `Cross-Origin-Opener-Policy: same-origin` e `Cross-Origin-Resource-Policy: same-origin`; as respostas da API enviam `Referrer-Policy: no-referrer` (além de `nosniff` e `no-store`). **HSTS é ação no painel da Cloudflare** (SSL/TLS › Edge Certificates › HTTP Strict Transport Security), não no código: ative com max-age de 6 meses, depois suba.

## CI e publicação
- `.github/workflows/testes.yml` roda todos os `web/tests/*.test.mjs` (a lista vem dos arquivos; `npm test` faz o mesmo) e confere `calc.js` igual ao do app. O job `navegador` (Playwright/Chromium: `csp_navegador.py` e `desktop_navegador.py`) roda à parte com `continue-on-error`, então ainda não bloqueia o APK.
- **O Cloudflare Pages publica por conta própria a cada push, em paralelo ao GitHub Actions:** um teste vermelho **não impede** o deploy da web (só o APK espera os testes). Para travar de verdade, ative em *Settings › Branches* uma regra de proteção para `main` exigindo o check "Testes" e trabalhe por pull request, e/ou configure o Pages para publicar só de uma branch de produção. Essa configuração é externa ao código e não foi feita.
