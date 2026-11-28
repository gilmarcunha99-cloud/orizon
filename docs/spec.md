# Spec Técnica · Orizon Pass

> Documento em duas partes. **Stack atual** descreve o que está no código em 28/11/2026 (branch `homolog`, commit `b68a624`). **Stack alvo** descreve para onde o projeto vai, por decisão de Adriano em 27/11/2026 (ver [briefing.md](briefing.md)). Até a fase 1 da migração terminar, o código segue a stack atual. As regras de cada tela estão em [specs/](specs/README.md); o plano de migração em [migracao/](migracao/README.md).

## Stack atual

| Camada | Tecnologia |
|---|---|
| Runtime | Node 20 nas tipagens (`@types/node ^20`), sem `engines`; o CI usa Node 22 |
| Framework | Next.js 15.5.29, App Router, Turbopack, `middleware.ts` renovando a sessão a cada requisição |
| UI | React 19.1.0, TypeScript 5 strict, alias `@/*` para `src/` |
| Estilo | CSS puro em `src/app/globals.css`, variáveis `--oz-*`; sem Tailwind |
| Fontes | `@fontsource/poppins` (400 a 700) e `@fontsource/oswald` (500, 600) importados no layout raiz |
| Ícones | SVG inline em `components/Icons.tsx` |
| Validação | Regex e funções próprias em `lib/validation.ts` e nos `*Regras.ts` de cada cadastro (CPF, CNPJ, celular, fixo, CEP, nascimento) |
| Banco | **Supabase Postgres**, 15 migrações em `supabase/migrations/` (1600 linhas), 16 tabelas, 24 funções, 31 políticas RLS |
| Autenticação | **Supabase Auth** via `@supabase/ssr`: senha, código OTP de 6 dígitos por e-mail (recuperação e convite). Hoje o código não chega: sem SMTP próprio o Supabase manda só link |
| E-mail | SMTP Mailgrid **ainda não ligado** no Supabase Auth; 4 templates HTML em `supabase/templates/` aguardando. Nenhum envio transacional próprio |
| Arquivos | Nenhum uso ainda |
| Pagamentos, PDF, vídeo | Nenhum |
| Mobile | Flutter (SDK ^3.14), `supabase_flutter`, `google_fonts`, `flutter_svg`, flavors `homolog` e `prod` |
| Testes | Site: `scripts/testar-regras.mjs` via `npm test` (28/11). App: 1 teste. Banco: CI aplica as migrações num Postgres 17 vazio depois de `supabase/tests/auth_stub.sql` |
| Lint e tipos | ESLint 9 (`FlatCompat`), `tsc --noEmit` (`npm run typecheck`) |
| Deploy | **Vercel**, root `apps/web`, preview por PR; branch `homolog` publicada em `orizon-git-homolog-zumar1.vercel.app`; push em `main` publica produção |
| CI | `.github/workflows/ci.yml`: jobs `web`, `mobile`, `banco` e `publicar-banco-homolog` (este último ignorado: segredos não cadastrados) |
| Segurança HTTP | `next.config.ts`: nosniff, X-Frame-Options DENY, Referrer-Policy, Permissions-Policy, HSTS; `poweredByHeader: false` |

### Variáveis de ambiente (atual, só nomes)

Site (`apps/web/.env.example`): `NEXT_PUBLIC_APP_ENV` (`local`, `homolog`, `prod`), `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (chave Publishable), `SUPABASE_SERVICE_ROLE_KEY` (chave Secret, só servidor: convites e consulta de acesso). Opcionais: `NEXT_PUBLIC_APP_VERSION`, `SITE_URL` (script de criar admin).
App (`apps/mobile/env/*.json`): `APP_ENV`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`.
CI (ambiente `homolog` do GitHub, não cadastrados): `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_PROJECT_ID`.

Sem as variáveis do Supabase o site sobe em modo "configuração pendente": as telas de login mostram um aviso em vez do formulário.

### Estrutura de pastas

```
apps/web/src/
  app/
    page.tsx                 redireciona para /entrar
    entrar/                  login (LoginForm)
    esqueci-senha/           ForgotPasswordFlow (modo recuperar)
    criar-senha/             ForgotPasswordFlow (modo convite), destino do link do e-mail
    primeiro-acesso/         PAUSADO: redireciona para /entrar; PrimeiroAcessoFlow guardado para o celular
    (painel)/
      layout.tsx             exige sessão, carrega o painel, Sidebar
      inicio/                redireciona para a primeira funcionalidade liberada
      m/[codigo]/            tela da funcionalidade (ou espaço reservado)
      m/[codigo]/[id]/       ficha: usuário, cliente, fornecedor ou patrocinador (id = uuid ou "novo")
      plataforma/            acoes.ts, acoesUsuario.ts, dados.ts, acesso.ts, usuarioRegras.ts, telas
      cadastros/             acoes{Cliente,Fornecedor,Empresa,Item,Patrocinador}.ts, dados*.ts, *Regras.ts,
                             CamposEmpresa.tsx (seções compartilhadas), ItensOferecidos.tsx, telas e formulários
      actions.ts             sair()
  components/                Brand, Icons, Legal, PasswordField, ConfigPending
  lib/                       env.ts, painel.ts, validation.ts, supabase/{client,server,middleware,admin}.ts
  middleware.ts
apps/web/scripts/            criar-admin.mjs, testar-tudo.mjs, testar-regras.mjs
apps/mobile/lib/             main.dart, core/env.dart, core/theme.dart
packages/brand/              tokens (css, json, dart), logo/*.svg
supabase/                    migrations/, templates/, seed.sql, tests/auth_stub.sql
docs/specs/                  um spec por funcionalidade no ar (regra do Gilmar: atualizado no mesmo PR)
docs/migracao/               plano da migração de stack
```

Convenções: nomes em português sem acento (`carregarPainel`, `salvarUsuario`, `usuario_perfil`); regra pura em `*Regras.ts` (sem import de React nem de Supabase, testável em Node), ações de servidor em `acoes*.ts`, carregadores em `dados*.ts`; textos do produto em pt-BR sem travessão.

### Rotas e server actions

Rotas públicas: `/entrar`, `/esqueci-senha`, `/criar-senha` (aceita `token_hash` e `email`). `/primeiro-acesso` redireciona para `/entrar`. Links `/termos` e `/privacidade` são referenciados mas não têm página.
Rotas protegidas (middleware exige sessão): `/inicio`, `/m/[codigo]`, `/m/[codigo]/[id]`.

Telas construídas em `/m/[codigo]` (10): `cadastros.perfis`, `cadastros.subtipos`, `plataforma.permissoes`, `cadastros.usuarios`, `cadastros.clientes`, `cadastros.fornecedores`, `cadastros.patrocinadores`, `cadastros.servicos`, `cadastros.mercadorias`, `cadastros.equipamentos` (as três últimas pela mesma `CatalogoTela`). Fichas em `/m/[codigo]/[id]`: usuários, clientes, fornecedores, patrocinadores.

Server actions (`"use server"`, retornam `{ ok, mensagem }` ou `{ ok: false, erro }`):

| Ação | Arquivo | Função do banco |
|---|---|---|
| `sair` | `(painel)/actions.ts` | `auth.signOut` |
| `salvarPerfil`, `excluirPerfil`, `salvarSubtipo` | `plataforma/acoes.ts` | escrita direta + `registrar_log`; cópia de permissões via `salvar_permissoes` |
| `salvarPermissoes` | `plataforma/acoes.ts` | `salvar_permissoes` |
| `salvarUsuario`, `reenviarConvite` | `plataforma/acoesUsuario.ts` | `inviteUserByEmail` (cliente admin) + `salvar_usuario` |
| `salvarCliente` | `cadastros/acoesCliente.ts` | `salvar_cliente` → `salvar_empresa('cliente')` |
| `salvarFornecedor(dados, itens)` | `cadastros/acoesFornecedor.ts` | `salvar_fornecedor` → `salvar_empresa('fornecedor')` + troca de `fornecedor_item` |
| `salvarPatrocinador` | `cadastros/acoesPatrocinador.ts` | `salvar_patrocinador` → `salvar_empresa('patrocinador')` |
| `salvarItem` | `cadastros/acoesItem.ts` | `salvar_item` |
| `buscarEmpresa(papel, documento)` | `cadastros/acoesEmpresa.ts` | `empresa_por_documento` |

Carregadores (`dados*.ts`) leem com o cliente de servidor sob RLS: `carregarPainel`, `carregarPerfis`, `carregarSubtipos`, `carregarMatriz`, `carregarUsuarios`, `carregarUsuario`, `carregarClientes`, `carregarCliente`, `carregarFornecedores`, `carregarFornecedor`, `carregarPatrocinadores`, `carregarPatrocinador`, `carregarCatalogo` (via `catalogo_itens`), `carregarItensFornecedor`. Não há rotas de API (`route.ts`).

### Modelo de dados atual (16 tabelas, lidas das migrações)

Regras gerais: chave UUID, datas em UTC (`timestamptz`), exclusão lógica por `excluido_em`, `atualizado_em` por trigger, padronização de caixa por trigger (nomes em caixa alta, e-mails em minúsculo, documentos só dígitos).

| Tabela | Campos | Relações e regras |
|---|---|---|
| `perfil` | `codigo` (pk), `nome` (único sem caixa), `descricao`, `participacao`, `sistema`, `ativo`, `ordem` | 10 perfis do sistema protegidos por trigger; Admin não pode ser inativado |
| `subtipo` | `id`, `perfil` (fk), `nome` (único por perfil sem caixa), `ativo` | |
| `usuario` | `id` (pk = `auth.users.id`), `nome`, `email`, `cpf` (único), `celular` (único por trigger), `data_nascimento`, `genero`, `ativo`, `excluido_em` | criado pelo trigger `ao_criar_conta` com perfil Visitante; `ativo`, `excluido_em` e `email` só mudam por quem tem `cadastros.usuarios:editar` |
| `usuario_perfil` | `id`, `usuario_id` (único: um perfil por pessoa), `perfil` (fk), `subtipo_id` (fk) | |
| `ficha_atleta` | `usuario_id` (pk), `cidade`, `uf`, `camiseta`, `grupo`, emergência, `tipo_sanguineo`, `saude_obs`, responsável | 1 por pessoa |
| `funcionalidade` | `codigo` (pk), `modulo`, `nome`, `ordem` | 27 itens |
| `permissao` | `perfil` (fk), `funcionalidade` (fk), `acao`; pk composta | Plataforma fica fora da matriz |
| `empresa` | `id`, `tipos[]` (cliente, fornecedor, patrocinador, expositor, grupo), `tipos_inativos[]`, `tipo_pessoa`, `documento` (único entre não excluídos), identificação, contato, endereço, `observacoes`; fornecedor: `categorias[]`, `descricao_servicos`, `meios_pagamento[]`, PIX, dados bancários; patrocinador: `participacao[]` (patrocinador, expositor), `ramo`, `descricao_comercial` | cadastro único por CNPJ/CPF; vários papéis; situação por papel; leitura por papel e permissão |
| `item` | `id`, `tipo` (servico, mercadoria, equipamento), `nome` (único por tipo entre não excluídos), `categoria` (uma das 13 de fornecedor), `unidade` (11 opções), `descricao`, `ativo`; equipamento: `proprio`, `alugado`, `qtd_propria`, `estado`, `patrimonio`, `local_guarda` | catálogo único; sem preço; não é excluído, é inativado; campos de patrimônio zerados quando não é próprio |
| `fornecedor_item` | `empresa_id`, `item_id`; pk composta | itens que o fornecedor oferece; só itens das categorias marcadas em "O que fornece" |
| `evento` | `id`, `nome`, `cliente_id` (fk empresa), `data_inicio`, `data_fim`, `local`, `status` | mínimo; sem tela |
| `papel_evento` | `id`, `evento_id`, `usuario_id`, `perfil` (fk), `subtipo_id`, `origem`; único por (evento, usuário, perfil) | |
| `importacao` | `id`, `evento_id`, `arquivo_nome`, `status`, contagens, `erros` jsonb, `criado_por` | sem tela |
| `termo_versao` | `id`, `tipo`, `versao`, `url`, `publicado_em` | versão 1.0 de cada |
| `consentimento` | `id`, `usuario_id`, `termo_versao_id`, `aceito_em`, `origem`; único por (usuário, termo) | |
| `log_auditoria` | `id` bigint, `usuario_id`, `acao`, `entidade`, `entidade_id`, `dados` jsonb, `criado_em` | somente inserção pela função `registrar_log`; só Admin lê |

Funções (24): acesso `tem_perfil`, `eh_admin`, `pode`, `funcionalidade_item`; gravação transacional `salvar_usuario`, `salvar_permissoes`, `salvar_empresa`, `salvar_cliente`, `salvar_fornecedor`, `salvar_patrocinador`, `salvar_item`, `registrar_log`; leitura `empresa_por_documento`, `eventos_do_cliente`, `catalogo_itens`; triggers `tocar_atualizado_em`, `ao_criar_conta`, `proteger_campos_usuario`, `proteger_perfil_sistema`, `padronizar_usuario`, `padronizar_ficha_atleta`, `checar_celular_unico`, `padronizar_empresa`, `padronizar_item`. Todas `security definer` com `search_path` vazio onde gravam.

Um `grant` geral dá a `authenticated` leitura e escrita em todas as tabelas; o controle real é RLS. Tabela nova precisa do seu `grant`.

### Como rodar e testar (atual)

```
cd apps/web
cp .env.example .env.local      # valores com Adriano ou Gilmar; Claude não digita chave
npm install
npm run dev                     # http://localhost:3000
npm test                        # scripts/testar-tudo.mjs roda scripts/testar-*.mjs
npm run lint && npm run typecheck && npm run build
```

App: `cd apps/mobile && flutter run --flavor homolog --dart-define-from-file=env/homolog.json`.
Banco local: o README cita `npx supabase start`, mas não há `supabase/config.toml`; o desenvolvimento aponta para o banco de homologação. Migração nova é aplicada à mão no SQL Editor e registrada em `supabase_migrations.schema_migrations`.
Admin: convite por e-mail (`npm run criar-admin -- email "Nome"` ou painel do Supabase). Nenhuma senha passa por chat.

## Stack alvo

Stack padrão da Laks, registrada em `~/.claude/skills/comparar-stack/stack-referencia.md` (captura do Vinco em 27/11/2026). Não reler o Vinco.

| Camada | Alvo | O que muda no Orizon |
|---|---|---|
| Runtime | Node 22.x fixado em `engines` | 1 linha no `package.json` |
| Framework | Next.js ^16, App Router, webpack, `output: 'standalone'` | `middleware.ts` vira `proxy.ts`; `@supabase/ssr` sai |
| UI | React ^19, TypeScript ^5 strict | igual |
| Estilo | Tailwind 3 + `@tailwindcss/forms`, tokens de `packages/brand` | opcional, tela a tela; o CSS atual pode conviver |
| Fontes | `next/font/google` (Poppins, Oswald) | 6 imports em 1 arquivo |
| Ícones | lucide-react | substituir `Icons.tsx` |
| Validação | Zod 4 nas server actions, schema compartilhado tela e servidor | `*Regras.ts` continuam como fonte das regras |
| Banco | **Firebase Firestore** via Admin SDK no servidor | mapeamento completo em [migracao/05-mapeamento-firestore.md](migracao/05-mapeamento-firestore.md) |
| Autenticação | **Firebase Authentication**, cookie de sessão `__session` via `createSessionCookie`, perfil lido do Firestore a cada request | todos os fluxos de login; código de 6 dígitos gerado pelo servidor (decisão em [prd.md](prd.md)) |
| E-mail | Nodemailer + SMTP Mailgrid, templates no código (`lib/mailgrid.ts`) | os 4 templates saem do Supabase |
| Arquivos | Firebase Storage | quando houver |
| Mobile | Flutter com `firebase_auth` e `cloud_firestore` | `main.dart` e `env.dart` |
| Testes | `scripts/testar-*.mjs` via `npm test`; regra testável em `.ts` puro importado direto pelo Node (type stripping, Node 22.18 ou superior) | base criada em 28/11 |
| Lint e tipos | ESLint 9 flat config nativo; `npx tsc --noEmit` | sair do `FlatCompat` |
| Deploy | Docker multi-stage (`node:22-alpine`), host próprio da Laks, `git push` não publica | Dockerfile novo, remover `vercel.json` |
| CI | Um job web: `npm ci`, `tsc --noEmit`, `lint`, `test`, `npm audit --omit=dev --audit-level=high`, `build`; mobile mantém `analyze` e `test` | jobs `banco` e `publicar-banco-homolog` saem |
| Ambientes | Dois projetos Firebase (homologação e produção), alias no `.firebaserc`, sem alias default | nomes a definir pela Laks |
| Segredos | `.env.local` + `service-account.json` (ou `FIREBASE_SERVICE_ACCOUNT_KEY`); segredos só em runtime, nunca no build Docker | |

### Variáveis de ambiente (alvo, só nomes)

Públicas: `NEXT_PUBLIC_APP_ENV`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`, `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID`.
Servidor: `FIREBASE_SERVICE_ACCOUNT_KEY` ou `GOOGLE_APPLICATION_CREDENTIALS`, `MAILGRID_HOST`, `MAILGRID_PORT`, `MAILGRID_USER`, `MAILGRID_PASS`, `MAILGRID_FROM`, `MAILGRID_FROM_NAME`, `MAILGRID_WEBHOOK_TOKEN` (Bearer exigido em `/api/webhooks/mailgrid`), `CODIGO_SEGREDO` (HMAC dos códigos de 6 dígitos). Os nomes e os valores não secretos já estão em `apps/web/.env.example`.
As variáveis `SUPABASE_*` deixam de existir.

### Mapeamento das tabelas para coleções Firestore

Resumo; o detalhe por coleção (campos, id, índices, regras, função TypeScript que substitui cada função SQL) está em [migracao/05-mapeamento-firestore.md](migracao/05-mapeamento-firestore.md).

| Tabela atual | Alvo |
|---|---|
| `usuario` + `usuario_perfil` + `ficha_atleta` | `usuarios/{uid}` com perfil e ficha embutidos |
| unicidade de `cpf`, `celular`, `email` | `unicos/{tipo_valor}` criado com `.create()` na mesma transação |
| `perfil` + `permissao` | `perfis/{codigo}` com mapa `permissoes` |
| `subtipo` | `subtipos/{id}` |
| `funcionalidade` | constante em código (`lib/funcionalidades.ts`) |
| `empresa` | `empresas/{documento}` (id = CNPJ ou CPF) |
| `item` | `itens/{id}`; unicidade de nome por tipo em `unicos/item_{tipo}_{nome}` |
| `fornecedor_item` | campo `itensOferecidos[]` em `empresas/{documento}` |
| `evento`, `papel_evento`, `importacao` | `eventos/{id}` com subcoleções `papeis` e `importacoes` |
| `termo_versao`, `consentimento` | `termosVersao/{id}`; `usuarios/{uid}/consentimentos/{termoVersaoId}` |
| `log_auditoria` | `logAuditoria/{id}`, só Admin SDK |

### Como rodar e testar (alvo)

```
cd apps/web
cp .env.example .env.local      # variáveis Firebase e Mailgrid de homologação
# service-account.json em apps/web (não versionado) ou FIREBASE_SERVICE_ACCOUNT_KEY
npm install
npm run dev
npm test
npx tsc --noEmit && npm run lint && npm run build
```

Firebase: sempre com alvo (`firebase deploy --only firestore:rules -P homolog`). Antes de `deploy --only firestore:indexes`, comparar os índices do projeto com o `firestore.indexes.json`, porque o deploy apaga os que não estão no arquivo.
