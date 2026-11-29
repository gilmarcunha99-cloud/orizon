# Fase 3 · Deploy e CI

Tamanho: M, 12 a 24 h. Pré-requisito: fases 1 e 2 concluídas, host da Laks: decisão de Adriano em 28/11/2026, o Orizon fica no mesmo host do Vinco por enquanto; domínios de homologação e produção ainda a enviar.

## Tarefas

| # | Tarefa | Arquivos | Depende de | Tam. | Horas | Verificação |
|---|---|---|---|---|---|---|
| 3.1 | **`output: 'standalone'`** no `next.config.ts` e `.dockerignore` | `apps/web/next.config.ts`, `apps/web/.dockerignore` | fase 2 | P | 0,5 a 1 | `npm run build` gera `.next/standalone/server.js` |
| 3.2 | **Dockerfile** multi-stage (deps, builder, runner) em `node:22-alpine`, igual ao do Vinco: `NEXT_PUBLIC_*` como `ARG` do build, segredos de servidor só em runtime, usuário `nextjs`, porta 3000 | `apps/web/Dockerfile` | 3.1 | P | 3 a 6 | `docker build` e `docker run` locais sobem o site; sem `service-account.json` dentro da imagem (`docker history` e `docker run ... ls`) |
| 3.3 | **Host da Laks**: homologação no ar a partir da imagem, variáveis de servidor configuradas no host, domínio `homolog.orizonsportss.com.br` (ou o que Adriano definir) apontando para ele | fora do repositório | 3.2 | M | 4 a 8 | login em homologação pelo domínio novo; e-mail de convite sai |
| 3.4 | **CI no modelo do Vinco**: job `web` com `npm ci`, `npx tsc --noEmit`, `npm run lint`, `npm test`, `npm audit --omit=dev --audit-level=high`, `npm run build` com `NEXT_PUBLIC_FIREBASE_*` fictícios; job `mobile` mantido; jobs `banco` e `publicar-banco-homolog` removidos; `concurrency` mantido | `.github/workflows/ci.yml` | fase 1 (sem Supabase) | P | 2 a 4 | CI verde num PR de teste; sem segredo do Supabase referenciado |
| 3.5 | **Regras e índices do Firestore no deploy**: documentar `firebase deploy --only firestore:rules,firestore:indexes -P homolog` como passo manual com conferência prévia dos índices (o deploy apaga os que não estão no arquivo); sem job automático, como no Vinco | `docs/homologacao.md` | 1.13 | P | 1 a 2 | passo a passo testado uma vez |
| 3.6 | **Desligar a Vercel**: remover `vercel.json`; Adriano ou Gilmar desconecta o projeto na Vercel; `README.md` e `docs/homologacao.md` reescritos: `git push` não publica | `apps/web/vercel.json`, `README.md`, `docs/homologacao.md` | 3.3 | P | 1 a 3 | repositório sem `vercel.json`; nenhuma menção a Vercel fora de `docs/analise-stack.md` e `docs/migracao/` |

Total: 12 a 24 h.

## Ordem sugerida

3.4 pode ser feita assim que a fase 1 remover o Supabase (tarefa 1.15), porque o job `banco` deixa de fazer sentido. O resto: 3.1 → 3.2 → 3.3 → 3.5 → 3.6.

## Riscos

- **Build do Next precisa das `NEXT_PUBLIC_FIREBASE_*`.** Sem elas o SDK web estoura no pré-render das páginas públicas. No CI entram fictícias (o Vinco documenta isso no próprio `ci.yml`); no Dockerfile entram como `ARG`.
- **Produção.** Esta fase publica homologação. A produção (`main`) só é publicada na liberação da Fase 1 do produto, com projeto Firebase próprio e host próprio; o Dockerfile é o mesmo.
- **Mailgrid.** Conta da Laks (`cloud25.mailgrid.net.br`, remetente `orizon@laks.net.br`), decidido em 28/11/2026. O endpoint do webhook (`/api/webhooks/mailgrid`) precisa ser cadastrado no painel do Mailgrid com o token, por Adriano, quando o host estiver no ar.

## Fora desta fase

Monitoramento, backup do Firestore e domínio de produção: entram no planejamento da liberação da Fase 1 do produto, não da migração.

## Andamento

| Tarefa | Data | Situação |
|---|---|---|
| 3.1 | 28/11/2026 | Pronta. `output: "standalone"` no `next.config.ts`; `.dockerignore` na raiz (o contexto do build é a raiz, porque `emails.ts` importa as cores de `packages/brand`). `.next/standalone/server.js` sobe e responde (`/entrar` 200, rotas protegidas indo para `/entrar`); `firebase-admin` vai como pacote externo, sem `.env` nem credencial dentro. |
| 3.2 | 28/11/2026 | Pronta, sem `docker build` real: esta máquina não tem Docker. `apps/web/Dockerfile` multi-stage `node:22-alpine` (deps, builder, runner), `NEXT_PUBLIC_*` como `ARG`, usuário `nextjs`, porta 3000. O contexto foi reproduzido numa pasta temporária só com o que o `.dockerignore` deixa entrar, e `npm ci` + `npm run build` passaram lá. Falta rodar `docker build` e `docker run` no host. |
| 3.3 | 29/11/2026 | Em parte. Endereço de homologação definido por Adriano: `https://staging.orizonpass-98377.gilmar-cunha.200-141-26-187.sslip.io`. O host responde, mas com o projeto modelo da hospedagem, e não é o mesmo host do Vinco (IPs diferentes). **Pendente (Adriano):** como publicar nesse host e as credenciais do Firebase; detalhes em `docs/homologacao.md`, seção 4.2. |
| 3.4 | 28/11/2026 | Pronta. CI com job `web` (tsc, lint, testes, `npm audit --omit=dev --audit-level=high`, build com `NEXT_PUBLIC_*` fictícias) e `mobile`; jobs `banco` e `publicar-banco-homolog` removidos. A auditoria acusava 5 falhas altas (nodemailer 7 e `@grpc/grpc-js` antigo): nodemailer foi para 10 e entraram os `overrides` do Vinco; zero falhas. Verificação no GitHub só no PR. |
| 3.5 | 28/11/2026 | Pronta: passo manual em `docs/homologacao.md` (seção 3), com a conferência dos índices antes do deploy. Sem job automático, como no Vinco. |
| 3.6 | 28/11/2026 | Pronta. `apps/web/vercel.json` removido e documentos sem Vercel como caminho de publicação. Decisão de Adriano: o projeto na Vercel do Gilmar fica conectado e ninguém mexe nele; depois do merge, o endereço antigo mostra "acesso não configurado" (esperado). |
| extra | 28/11/2026 | Feito sem acesso ao host: rota `/api/saude` (simples, e `?completo=1` com leitura mínima no Firestore), `HEALTHCHECK` no Dockerfile, `npm run imagem -- homolog --env-file <arquivo>` (só `NEXT_PUBLIC_*` viram `build-arg`; recusa se o projeto não for o do alias) e `npm run test:telas` (9 casos: sobe o site contra os emuladores e repete a homologação por HTTP). |

## Onde fica cada coisa

O host guarda pouco. O site não grava nada em disco: se o host cair ou for trocado, basta subir a mesma imagem em outro lugar.

| O quê | Onde fica |
|---|---|
| Dados (usuários, empresas, catálogo, permissões, log) | Firestore, projeto `orizon-homolog` ou `orizon-prod` |
| Logins e senhas | Firebase Authentication |
| Arquivos (fotos, PDFs, planilhas), quando existirem | Firebase Storage |
| E-mails | Mailgrid da Laks |
| Código | GitHub (repositório do Gilmar, Laks colaboradora) |
| O site rodando | imagem Docker no host da Laks (o mesmo do Vinco) |
| Segredos de servidor | variáveis de ambiente no host, nunca no repositório nem na imagem |

**Backup do Firestore não está configurado.** É ligado no console do Firebase (backups agendados ou recuperação pontual), não depende do host, e precisa estar ligado antes de existir dado de produção.

**Atualização de 29/11/2026:** a homologação do Orizon não fica no host do Vinco, e sim em `staging.orizonpass-98377.gilmar-cunha.200-141-26-187.sslip.io` (hospedagem com projeto modelo próprio). O parágrafo abaixo vale só como histórico.

**Como o Vinco roda no host: a confirmar.** Em 28/11/2026 Adriano não sabia dizer se é Docker puro ou um painel (Easypanel, Coolify), nem qual proxy cuida do HTTPS; o repositório do Vinco só tem o Dockerfile. A imagem do Orizon serve para os dois casos (porta 3000, `HEALTHCHECK`, variáveis em runtime). Conferir no primeiro acesso ao host e registrar aqui.
