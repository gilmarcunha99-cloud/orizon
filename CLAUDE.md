# Orizon Pass: o que é específico deste projeto

As regras gerais (ler e atualizar os docs, git, segredos, testes antes de commitar, mock de integrações em teste) estão no CLAUDE.md da raiz de Projects. Quem trabalha neste repositório fora da pasta Projects não as vê: elas valem mesmo assim.

## O projeto

Plataforma Orizon Sports para gestão de eventos esportivos (corridas de rua e beach tênis). O [README.md](README.md) descreve a estrutura, os ambientes e como rodar.

- `apps/web/`: Next.js 15 com Firebase (Firestore e Auth pelo Admin SDK no servidor), Nodemailer + Mailgrid e Zod. Login, painel administrativo e portal público.
- `apps/mobile/`: Flutter, app Orizon Pass (Android e iOS).
- `packages/brand/`: cores, fontes e logos. É a fonte única da marca: não copie valores para o código.
- Raiz: `firebase.json`, `.firebaserc` (aliases `homolog` e `prod`, sem default), `firestore.rules` e `firestore.indexes.json`.
- `supabase/`: legado da stack antiga, sai no corte da migração. Não acrescente nada nela.
- `docs/homologacao.md`: passo a passo dos ambientes (Firebase, Mailgrid da Laks, emuladores locais).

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
- Decisão de Adriano (28/11/2026): ele não autoriza nada no meio da migração. Claude segue de fase em fase sem perguntar, decide o que tiver padrão sensato e registra nos docs; só para por ação destrutiva, ação para fora (push, PR, deploy, mensagem) ou credencial que só ele entrega. A decisão do PR único volta para ele no fim.
- Fase 1 (banco e auth) concluída na branch `migracao/stack` em 28/11/2026; andamento e pendências em `docs/migracao/01-banco-auth.md`.
- Testes: `npm test` em `apps/web` roda `scripts/testar-*.mjs`. Os testes importam `.ts` puros direto (type stripping do Node, 22.18 ou superior): regra de negócio que precisa de teste fica em `*Regras.ts` ou `src/lib/*.ts`, sem React, recebendo banco, Auth e correio como parâmetro e importando outros módulos com extensão `.ts`. Os falsos ficam em `scripts/apoio/firestore-falso.mjs`. As regras do Firestore são testadas no emulador com `npm run test:regras`.

## Branches e deploy

- Toda mudança entra por pull request em `homolog` (durante a migração, o único PR de `migracao/stack`). Nunca commite direto em `homolog` nem em `main`.
- `main` só recebe código na liberação da Fase 1. Um push em `main` publica em produção.
- Regras e índices do Firestore são publicados com `firebase deploy --only firestore -P homolog` (ou `-P prod`). Mudança neles é uma mudança de produção em potencial: revise antes.

## Verificações antes de commitar

Reproduzem o CI de `.github/workflows/ci.yml`:

- Site, em `apps/web`: `npm test`, `npm run lint`, `npm run typecheck` e `npm run build`.
- App, em `apps/mobile`: `flutter analyze` e `flutter test`.
- Regras do Firestore, quando mexer em `firestore.rules`: `npm run test:regras` (precisa de Java para o emulador).
- Mexeu em login, sessão, permissão ou rota: `npm run test:telas` (sobe o site contra os emuladores; nenhum e-mail real sai).

## Banco (Firestore)

- Modelo em `docs/migracao/05-mapeamento-firestore.md` e `docs/spec.md`. Coleções e campos em camelCase, português sem acento.
- Só o servidor grava (Admin SDK). Toda função pública de `src/lib/*.ts` confere `pode()` antes e grava o log na mesma transação.
- Valor que não pode repetir (CPF, celular, e-mail, documento de empresa, nome de item ou perfil) passa por `unicos/` com `tx.create()`.
- Entrada das server actions passa por um schema Zod (`src/lib/entrada.ts`).
- Coleção nova que o app lê: regra em `firestore.rules` e teste em `scripts/testar-regras-firestore.mjs` no mesmo commit.

## Ambiente local

- `apps/web/.env.example` lista as variáveis. Copie para `.env.local` e peça ao Adriano ou ao Gilmar os valores: Claude não digita chave.
- `service-account.json` e `FIREBASE_SERVICE_ACCOUNT_KEY` só existem no servidor. Nunca em componente de cliente, no app Flutter ou em log. Claude não abre esses arquivos.
- Conta de Admin é criada por convite por e-mail: `npm run criar-admin -- -P homolog email "Nome"`. Nenhuma senha passa por chat.
- Sem conta nenhuma, dá para rodar contra os emuladores do Firebase (seção 7 de `docs/homologacao.md`); com emulador nenhum e-mail real sai.

## Texto

Textos do produto em português do Brasil, sem travessão nem meia-risca.
