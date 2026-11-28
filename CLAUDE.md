# Orizon Pass: o que é específico deste projeto

As regras gerais (ler e atualizar os docs, git, segredos, testes antes de commitar, mock de integrações em teste) estão no CLAUDE.md da raiz de Projects. Quem trabalha neste repositório fora da pasta Projects não as vê: elas valem mesmo assim.

## O projeto

Plataforma Orizon Sports para gestão de eventos esportivos (corridas de rua e beach tênis). O [README.md](README.md) descreve a estrutura, os ambientes e como rodar.

- `apps/web/`: Next.js 15 com Supabase. Login, painel administrativo e portal público, publicado na Vercel.
- `apps/mobile/`: Flutter, app Orizon Pass (Android e iOS).
- `packages/brand/`: cores, fontes e logos. É a fonte única da marca: não copie valores para o código.
- `supabase/`: migrações numeradas, templates de e-mail de login e `seed.sql`.
- `docs/homologacao.md`: passo a passo dos ambientes. As contas Supabase, Vercel e Mailgrid são do Gilmar.

## Documentação

Leia antes de mexer. Mudou comportamento, regra, fluxo, rota ou modelo de dados: atualize o documento afetado na mesma sessão.

- [docs/briefing.md](docs/briefing.md): o que é, quem usa, papel da Laks, status e a decisão de migração.
- [docs/spec.md](docs/spec.md): stack atual e stack alvo, variáveis (só nomes), estrutura, rotas, server actions, as 16 tabelas e o resumo do mapeamento para Firestore.
- [docs/prd.md](docs/prd.md): regras por módulo e invariantes, cada uma marcada como confirmada no código ou hipótese a validar com o Gilmar.
- [docs/workflows.md](docs/workflows.md): fluxos transversais (login, menu e permissões, caminho comum de gravação, operação, deploy).
- [docs/specs/](docs/specs/README.md): um spec por funcionalidade no ar, com as decisões do Gilmar datadas. Regra dele (27/11): todo PR que muda uma tela atualiza o spec dela no mesmo PR.
- [docs/migracao/](docs/migracao/README.md): plano da migração de stack, uma pasta com fases, mapeamento Firestore, congelamento e checklist de corte.
- [docs/analise-stack.md](docs/analise-stack.md): comparação com a stack padrão da Laks e estimativa.

## Migração de stack (decidida em 27/11/2026, em curso)

O projeto é controlado pela Laks e vai para a stack padrão da Laks (a do Vinco: Next 16, Firebase Firestore, Auth e Storage, Nodemailer + Mailgrid, Docker em host próprio, testes em `scripts/testar-*.mjs`). Não há dados de produção. Caminho: **reescrever em cima deste repositório**; o monorepo fica. Ordem: banco e auth primeiro, base junto, deploy e CI por último. O Gilmar não mexe no repositório até a entrega (congelamento de 28/11): nenhuma funcionalidade nova entra durante a migração, só o que está em `docs/migracao/`.

- Decisão de Adriano (28/11/2026): a migração inteira vai numa única branch `migracao/stack`, com commits locais por tarefa e **um só PR em `homolog` no fim**. Antes de cada commit: `npm test`, `typecheck`, `lint` e `build` verdes. Claude homologa as telas sozinho, sem chamar Adriano.
- Até a fase 1 terminar, o código em `homolog` segue a stack atual (Supabase). Não misturar os dois provedores na mesma tela.
- Testes: `npm test` em `apps/web` roda `scripts/testar-*.mjs`. Os testes importam `.ts` puros direto (type stripping do Node, 22.18 ou superior): regra de negócio que precisa de teste fica em `*Regras.ts` ou `lib/*.ts` sem React nem Supabase.

## Branches e deploy

- Toda mudança entra por pull request em `homolog` (durante a migração, o único PR de `migracao/stack`). Nunca commite direto em `homolog` nem em `main`.
- `main` só recebe código na liberação da Fase 1. Um push em `main` publica em produção.
- Cada merge em `homolog` aplica as migrações no banco de homologação automaticamente (workflow `publicar-banco-homolog`). Migração nova é uma mudança de produção em potencial: revise antes de mesclar.

## Verificações antes de commitar

Reproduzem o CI de `.github/workflows/ci.yml`:

- Site, em `apps/web`: `npm run lint`, `npm run typecheck` e `npm run build`.
- App, em `apps/mobile`: `flutter analyze` e `flutter test`.
- Banco: as migrações de `supabase/migrations/` precisam aplicar em ordem num banco vazio, depois de `supabase/tests/auth_stub.sql`.

## Banco e migrações

- Migração nova: arquivo em `supabase/migrations/` com prefixo de data e hora maior que o último, nunca editar uma migração já mesclada.
- Nome de tabela, coluna e função em português, sem acento, como as migrações existentes.
- Grants e políticas de RLS acompanham a migração que cria a tabela.

## Ambiente local

- `apps/web/.env.example` lista as variáveis. Copie para `.env.local` e peça ao Adriano ou ao Gilmar os valores: Claude não digita chave.
- `SUPABASE_SERVICE_ROLE_KEY` só existe no servidor. Nunca em componente de cliente, no app Flutter ou em log.
- Conta de Admin é criada por convite por e-mail (`npm run criar-admin` ou pelo painel do Supabase). Nenhuma senha passa por chat.

## Texto

Textos do produto em português do Brasil, sem travessão nem meia-risca.
