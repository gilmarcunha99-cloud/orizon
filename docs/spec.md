# Spec Técnica · Orizon Pass

> Stack do código na branch `migracao/stack` em 28/11/2026, depois da fase 1 da migração (banco e autenticação no Firebase). A stack antiga (Supabase e Vercel) está descrita no histórico deste arquivo e em [analise-stack.md](analise-stack.md). As regras de cada tela estão em [specs/](specs/README.md); o plano e o andamento da migração em [migracao/](migracao/README.md).

## Stack

| Camada | Tecnologia |
|---|---|
| Runtime | Node 22.x (`engines`), `@types/node ^22`; os testes importam `.ts` direto (type stripping, Node 22.18 ou superior) |
| Framework | Next.js 16 (webpack), App Router; `proxy.ts` (o antigo middleware) só confere se o cookie de sessão existe |
| UI | React 19.1, TypeScript 5 strict, alias `@/*` para `src/`, `allowImportingTsExtensions` |
| Estilo | CSS puro em `src/app/globals.css`, variáveis `--oz-*`; sem Tailwind (decisão de 28/11/2026) |
| Fontes e ícones | `next/font/google` (Poppins e Oswald) e lucide-react por `components/Icons.tsx` |
| Validação | Zod 4 na entrada das server actions (`src/lib/entrada.ts`), com as regras de `*Regras.ts` e `lib/validation.ts` |
| Banco | **Firestore** pelo Admin SDK (`firebase-admin` 13) só no servidor; regras em `firestore.rules` para o app |
| Autenticação | **Firebase Authentication**: login com o SDK web (`firebase` 12) sem persistência no navegador, cookie de sessão `__session` (14 dias ou de navegador) criado em `/api/sessao`, validado no layout; código de 6 dígitos próprio para convite e Esqueci minha senha |
| E-mail | Nodemailer + Mailgrid da Laks (`cloud25.mailgrid.net.br`, `orizon@laks.net.br`); envio registrado em `emailsEnviados`; webhook de entrega em `/api/webhooks/mailgrid` |
| Arquivos, pagamentos, PDF | Nenhum uso ainda |
| Mobile | Flutter 3.50 (Dart ^3.14), `firebase_core`, `firebase_auth`, `cloud_firestore`, opções por `--dart-define`; flavors `homolog` e `prod` |
| Testes | `npm test` roda 12 scripts `scripts/testar-*.mjs` com Firestore, Auth e correio falsos (`scripts/apoio/`); `npm run test:regras` testa `firestore.rules` no emulador; `npm run test:telas` sobe o site contra os emuladores e homologa as telas por HTTP; app: `flutter test` |
| Lint e tipos | ESLint 9 flat nativo (`defineConfig`), `tsc --noEmit` |
| Deploy | Imagem Docker multi-stage (`apps/web/Dockerfile`, `node:22-alpine`, `output: standalone`, contexto na raiz por causa de `packages/brand`) no host da Laks, o mesmo do Vinco; `git push` não publica |
| CI | `.github/workflows/ci.yml`: job `web` (tsc, lint, testes, `npm audit --omit=dev --audit-level=high`, build com `NEXT_PUBLIC_*` fictícias) e job `mobile` (analyze, test) |
| Segurança HTTP | `next.config.ts`: nosniff, X-Frame-Options DENY, Referrer-Policy, Permissions-Policy, HSTS; `poweredByHeader: false`; `serverExternalPackages: ["firebase-admin"]` |

### Variáveis de ambiente (só nomes)

Públicas: `NEXT_PUBLIC_APP_ENV`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`, `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID`.
Servidor: `FIREBASE_SERVICE_ACCOUNT_KEY` (ou o arquivo `apps/web/service-account.json`), `MAILGRID_HOST`, `MAILGRID_PORT`, `MAILGRID_USER`, `MAILGRID_PASS`, `MAILGRID_FROM`, `MAILGRID_FROM_NAME`, `MAILGRID_WEBHOOK_TOKEN`, `CODIGO_SEGREDO`.
Só desenvolvimento local: `FIRESTORE_EMULATOR_HOST`, `FIREBASE_AUTH_EMULATOR_HOST`, `NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST` (ignoradas em produção).
App: `APP_ENV` e `FIREBASE_*` em `apps/mobile/env/<ambiente>.json` (fora do git).

### Estrutura de pastas

```
apps/web/src/
  app/
    page.tsx                 redireciona para /entrar
    entrar/                  login (LoginForm, abrirSessao)
    esqueci-senha/           ForgotPasswordFlow (modo recuperar)
    criar-senha/             ForgotPasswordFlow (modo convite), destino do botão do e-mail
    primeiro-acesso/         pausado: redireciona para /entrar
    termos/, privacidade/    páginas públicas, versão 1.0
    api/sessao/              cookie de sessão a partir do ID token
    api/codigo/, api/codigo/conferir/, api/senha/
                             código de 6 dígitos e gravação da senha
    api/webhooks/mailgrid/   status de entrega dos e-mails
    (painel)/
      layout.tsx             exige sessão válida, carrega o painel, Sidebar
      inicio/                redireciona para a primeira funcionalidade liberada
      m/[codigo]/            tela da funcionalidade (ou espaço reservado)
      m/[codigo]/[id]/       ficha: usuário, cliente, fornecedor ou patrocinador (id do documento ou "novo")
      plataforma/            acoes.ts, acoesUsuario.ts, dados.ts, acesso.ts, usuarioRegras.ts, telas
      cadastros/             acoes*.ts, dados*.ts, *Regras.ts, CamposEmpresa.tsx, ItensOferecidos.tsx, telas
      actions.ts             sair()
  components/                Brand, Icons, Legal, DocumentoLegal, PasswordField, ConfigPending
  lib/
    firebase-admin.ts, firebase.ts, env.ts, sessao.ts, painel.ts, acao.ts, servidor.ts
    acesso.ts                ator, pode, ehAdmin, exigir, montarMenu
    funcionalidades.ts       as 27 funcionalidades do menu
    perfis.ts, usuarios.ts, empresas.ts, itens.ts, eventos.ts
                             regras de cada tela, testadas em scripts/testar-*.mjs
    codigos.ts, senha.ts     código de 6 dígitos, Esqueci minha senha, Criar senha
    emails.ts, correio.ts, mailgrid.ts, fila.ts, webhookMailgrid.ts
    unicos.ts, auditoria.ts, entrada.ts, semente.ts, validation.ts
  proxy.ts
apps/web/scripts/            criar-admin, semear, conferir-firebase, testar-*.mjs, apoio/firestore-falso.mjs
apps/mobile/lib/             main.dart, core/env.dart, core/theme.dart
packages/brand/              tokens (css, json, dart), logo/*.svg
firebase.json, .firebaserc, firestore.rules, firestore.indexes.json
docs/specs/                  um spec por funcionalidade (atualizado no mesmo PR que muda a tela)
docs/migracao/               plano e andamento da migração de stack
```

Convenções: nomes em português sem acento (`carregarPainel`, `salvarUsuario`); regra pura em `*Regras.ts`; regra com banco em `src/lib/*.ts` recebendo banco, Auth e correio como parâmetro; ações de servidor em `acoes*.ts` passando por `executar()`; carregadores em `dados*.ts`; textos do produto em pt-BR sem travessão.

### Rotas e server actions

Rotas públicas: `/entrar`, `/esqueci-senha`, `/criar-senha` (aceita `email` e `codigo`), `/termos`, `/privacidade`. `/primeiro-acesso` redireciona para `/entrar`.
Rotas de API: `GET /api/saude`, `POST /api/sessao`, `POST /api/codigo`, `POST /api/codigo/conferir`, `POST /api/senha`, `POST /api/webhooks/mailgrid`.
Rotas protegidas: `/inicio`, `/m/[codigo]`, `/m/[codigo]/[id]`.

Telas construídas em `/m/[codigo]` (10): `cadastros.perfis`, `cadastros.subtipos`, `plataforma.permissoes`, `cadastros.usuarios`, `cadastros.clientes`, `cadastros.fornecedores`, `cadastros.patrocinadores`, `cadastros.servicos`, `cadastros.mercadorias`, `cadastros.equipamentos`.

| Ação | Arquivo | Regra em `src/lib` |
|---|---|---|
| `sair` | `(painel)/actions.ts` | revoga os tokens e apaga o cookie |
| `salvarPerfil`, `excluirPerfil`, `salvarSubtipo`, `salvarPermissoes` | `plataforma/acoes.ts` | `perfis.ts` |
| `salvarUsuario`, `reenviarConvite` | `plataforma/acoesUsuario.ts` | `usuarios.ts` |
| `salvarCliente`, `salvarFornecedor(dados, itens)`, `salvarPatrocinador` | `cadastros/acoes*.ts` | `empresas.ts` |
| `buscarEmpresa(papel, documento)` | `cadastros/acoesEmpresa.ts` | `empresas.ts` |
| `salvarItem` | `cadastros/acoesItem.ts` | `itens.ts` |

### Modelo de dados (Firestore)

Detalhe por coleção em [migracao/05-mapeamento-firestore.md](migracao/05-mapeamento-firestore.md). Campos em camelCase; datas como `Timestamp` (as listas mandam para a tela em texto ISO).

| Coleção | Conteúdo |
|---|---|
| `usuarios/{uid}` | dados pessoais, `perfil`, `subtipoId`, `fichaAtleta` embutida, `ativo`, `conviteEnviadoEm`, `ultimoAcessoEm`; `uid` igual ao do Auth (UUID nos cadastros do painel) |
| `usuarios/{uid}/consentimentos/{termoVersaoId}` | aceite dos termos (`aceitoEm`, `origem`) |
| `perfis/{codigo}` | nome, descrição, participação, sistema, ativo, ordem e o mapa `permissoes` |
| `subtipos/{id}` | perfil, nome, ativo |
| `empresas/{id}` | papéis `tipos[]`, `tiposInativos[]`, documento, campos das telas 2.2 a 2.4, `itensOferecidos[]` |
| `itens/{id}` | catálogo (tipo, nome, categoria, unidade, patrimônio do equipamento próprio) e `fornecedoresQtd` |
| `eventos/{id}`, `papeis/{usuario_perfil}`, `importacoes/{id}` | mínimo, sem tela |
| `termosVersao/{id}` | `termos_uso-1.0` e `politica_privacidade-1.0` |
| `unicos/{tipo_valor}` | unicidade de CPF, celular, e-mail, documento, nome de item, sub-tipo e perfil |
| `logAuditoria/{id}` | quem fez, o quê, quando; gravado na mesma transação |
| `codigosAcesso/{e-mail}` | HMAC do código de 6 dígitos, validade, tentativas |
| `emailsEnviados/{id da fila}` | para quem, tipo, status de entrega |

### Como rodar e testar

```
cd apps/web
cp .env.example .env.local      # valores com Adriano; Claude não digita chave
npm install
npm run dev
npm test                        # 12 scripts com banco falso
npm run test:regras             # regras do Firestore no emulador (Java)
npm run test:telas              # site contra os emuladores: login, permissões, telas
npm run lint && npm run typecheck && npm run build
```

Sem conta nenhuma: emuladores do Firebase, seção 7 de [homologacao.md](homologacao.md).
Firebase sempre com alvo explícito (`-P homolog` ou `-P prod`). Antes de publicar índices, compare os do projeto com `firestore.indexes.json`: o deploy apaga os que não estão no arquivo.
App: `cd apps/mobile && flutter run --flavor homolog --dart-define-from-file=env/homolog.json`.
Admin: `npm run criar-admin -- -P homolog email "Nome"`. Dados de referência: `npm run semear -- -P homolog`.

## Publicação

```
docker build -f apps/web/Dockerfile --build-arg NEXT_PUBLIC_APP_ENV=homolog --build-arg NEXT_PUBLIC_APP_URL=... \
  --build-arg NEXT_PUBLIC_FIREBASE_API_KEY=... (demais NEXT_PUBLIC_FIREBASE_*) -t orizon-web .
docker run -p 3000:3000 --env-file <variáveis de servidor> orizon-web
```

A configuração pública entra como `ARG` no build; segredos de servidor só na execução, pelo host. A imagem não leva `.env*`, `service-account*.json`, `docs/`, `supabase/` nem o app Flutter (`.dockerignore` na raiz). Dependências: `overrides` iguais aos do Vinco (`@grpc/grpc-js` e `uuid`) para a auditoria de produção ficar limpa.

## O que ainda falta

Só o que depende de conta ou de acesso: projeto Firebase real, host da Laks e domínios, desligar a Vercel e o corte (`docs/migracao/06-checklist-corte.md`).
