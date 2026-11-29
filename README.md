# Orizon

Plataforma Orizon Sports para gestão de eventos esportivos (corridas de rua e beach tênis). App: **Orizon Pass**.

## Estrutura

```
apps/
  web/        Next.js: login, painel administrativo e portal público
  mobile/     Flutter: app Orizon Pass (Android e iOS)
packages/
  brand/      cores, fontes e logos da marca (fonte única)
firebase.json, .firebaserc, firestore.rules, firestore.indexes.json
              configuração do Firebase (projetos homolog e prod, regras e índices do Firestore)
docs/         briefing, spec, prd, workflows, specs das funcionalidades e o plano da migração de stack
supabase/     legado da stack antiga: sai no corte da migração (docs/migracao/06-checklist-corte.md)
.github/      verificações automáticas
```

## Stack

Next.js com Firebase (Firestore e Authentication pelo Admin SDK no servidor), e-mail por Nodemailer e Mailgrid,
validação com Zod, app Flutter com Firebase. É a stack padrão da Laks (a do Vinco); a migração de 28/11/2026 está
descrita em [docs/migracao/](docs/migracao/README.md).

## Ambientes

| Ambiente | Branch | Firebase | App |
| --- | --- | --- | --- |
| Homologação | `homolog` | `orizon-homolog` | Orizon Pass HML (`br.com.orizon.pass.hml`) |
| Produção | `main` | `orizon-prod` | Orizon Pass (`br.com.orizon.pass`) |

Toda mudança entra por pull request em `homolog`. A `main` só recebe código na liberação da Fase 1.
Passo a passo de configuração: [docs/homologacao.md](docs/homologacao.md).

## Rodar localmente

Site (em `apps/web`, com Node 22.18 ou superior):

```powershell
Copy-Item .env.example .env.local
npm install
npm run dev
```

Preencha o `.env.local` com a configuração do Firebase de homologação e coloque o `service-account.json` em `apps/web`
(os dois ficam fora do git). Sem conta nenhuma, dá para rodar contra os emuladores do Firebase: veja a seção 7 de
[docs/homologacao.md](docs/homologacao.md).

Verificações (as mesmas do CI):

```powershell
npm test; npm run typecheck; npm run lint; npm run build
```

App (Android):

```powershell
cd apps/mobile
Copy-Item env/homolog.example.json env/homolog.json
flutter run --flavor homolog --dart-define-from-file=env/homolog.json
```

## Documentação

- [docs/briefing.md](docs/briefing.md), [docs/spec.md](docs/spec.md), [docs/prd.md](docs/prd.md), [docs/workflows.md](docs/workflows.md).
- Specs das funcionalidades: [docs/specs/](docs/specs/README.md).
- Todo pull request que cria ou muda uma funcionalidade atualiza o spec dela e os documentos afetados no mesmo pull request.
