# Checklist de corte: desligar Supabase e Vercel

Marcar cada item com a data. A migração termina quando todos estiverem marcados. Itens com **[Adriano]** ou **[Gilmar]** dependem de uma conta ou decisão deles; Claude não cria conta nem digita chave.

## Antes de começar a fase 1

- [ ] **[Adriano]** Projetos Firebase criados: homologação e produção, região `southamerica-east1`, nomes definidos (sugestão: `orizon-homolog` e `orizon-prod`, iguais aos do Supabase). Firestore em modo nativo, Authentication com provedor e-mail e senha ligado.
- [ ] **[Adriano]** `service-account.json` de homologação entregue fora do chat e colocado em `apps/web/` (no `.gitignore`). Em 28/11 Adriano disse que envia depois.
- [x] 28/11/2026. Mailgrid da Laks: `cloud25.mailgrid.net.br`, remetente `orizon@laks.net.br`. Falta Adriano preencher `MAILGRID_PASS` em `apps/web/.env.local` e, quando o host estiver no ar, cadastrar o webhook com `MAILGRID_WEBHOOK_TOKEN` no painel do Mailgrid.
- [x] 28/11/2026. Login por código de 6 dígitos, decidido por Adriano (tarefa 1.6).
- [ ] `.firebaserc` com os dois aliases e sem default; `firebase use` nunca fixado.

## Durante a fase 1

- [x] 28/11/2026. Base de testes rodando (`npm test` em `apps/web`): 12 scripts; regras do Firestore no emulador (`npm run test:regras`).
- [x] 28/11/2026. Tarefas 1.1 a 1.18 marcadas em [01-banco-auth.md](01-banco-auth.md), com o que falta de conexão real em cada uma.
- [ ] `scripts/semear.mjs` rodado em homologação; perfis, sub-tipos e termos conferidos pelo console.
- [ ] Admin de homologação recriado por convite (`scripts/criar-admin.mjs` novo) para o e-mail de Adriano e para o do Gilmar.
- [ ] As 10 telas conferidas contra os specs em homologação com Firebase (checklist por tela: lista, criar, editar, mensagens de erro, permissão negada). Feito por Claude sozinho, revisando até estar perfeito, sem chamar Adriano.
- [ ] Webhook do Mailgrid testado com um bounce real (tarefa 1.17).
- [ ] App Flutter de homologação abre e autentica no Firebase.
- [x] 28/11/2026. `grep -ri supabase apps/ packages/` vazio (fora o `apps/web/.env.local`, local e fora do git).

## Corte

- [ ] `homolog` na Vercel apontando para o Firebase (variáveis trocadas) e funcionando: é o momento em que o Gilmar pode voltar a mostrar o sistema na stack nova, antes mesmo do host próprio.
- [x] 28/11/2026. Fase 2 concluída (Next 16, Zod, fontes, ícones, ESLint); Tailwind fora por decisão.
- [ ] **[Adriano]** Homologação no ar em `https://staging.orizonpass-98377.gilmar-cunha.200-141-26-187.sslip.io` (endereço definido em 29/11/2026; hoje serve o projeto modelo da hospedagem). Falta saber como publicar lá.
- [ ] CI de um job verde (jobs `banco` e `publicar-banco-homolog` removidos em 28/11/2026; falta o CI rodar no PR).
- [x] 28/11/2026. `vercel.json` removido. Decisão de Adriano: a Vercel do Gilmar fica conectada e não é pré-requisito do merge; depois do merge o endereço antigo de homologação mostra "acesso não configurado" até ter as variáveis do Firebase ou ser abandonado. A homologação oficial passa a ser a imagem no host da Laks.
- [ ] Pasta `supabase/` removida do repositório (as migrações ficam no histórico do git; copiar `supabase/migrations/` para `docs/migracao/historico-sql/` antes, para consulta).
- [ ] **[Gilmar]** Projeto Supabase `orizon-homolog` pausado ou excluído.
- [ ] `README.md`, `docs/homologacao.md`, `docs/spec.md` (só stack nova), `docs/specs/*` (seção Banco), `docs/workflows.md`, `CLAUDE.md` reescritos; `docs/analise-stack.md` e `docs/migracao/` ganham uma nota de encerramento com a data.
- [ ] `~/.claude/skills/comparar-stack/` não precisa mudar (o Orizon passa a ser Igual na maioria das camadas; rodar a skill de novo como conferência final e guardar o relatório em `docs/analise-stack.md`).

## Antes da produção

- [ ] **[Adriano]** Backup do Firestore ligado no projeto `orizon-prod` (console do Firebase).
- [ ] Conferir como o Vinco roda no host (Docker puro ou painel, qual proxy) e registrar em [03-deploy-ci.md](03-deploy-ci.md).

## Decisões pendentes de Adriano

Tomadas em 28/11/2026: código de 6 dígitos no login; `fornecedoresQtd` desnormalizado em `itens`; docs e testes ficam sem commit por enquanto (ninguém mais mexe na pasta); a cadência de PR durante a migração ainda está em aberto.

- [x] 28/11/2026. Repositório fica com o Gilmar, Laks como colaboradora. Secrets do CI no repositório dele; ele desliga a Vercel no corte.
- [x] 29/11/2026. Domínio de homologação: `staging.orizonpass-98377.gilmar-cunha.200-141-26-187.sslip.io`.
- [ ] Domínio de produção (Adriano envia).
- [x] 28/11/2026. Tailwind não será feito.
- [x] 28/11/2026. Páginas `/termos` e `/privacidade` entram na fase 1 (tarefa 1.18): Claude redige, Adriano revisa.
- [x] 28/11/2026. Um único PR no fim; homologação feita por Claude sozinho.
