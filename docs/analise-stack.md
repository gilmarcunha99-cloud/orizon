# Análise de stack: Orizon Pass x stack padrão Laks (Vinco)

Alvo: `Laks/Satelites/Orizon-Pass`, branch `homolog`, commit `a8fd73f`, analisado em 27/11/2026.
Referência: stack do Vinco capturada em 27/11/2026 (`~/.claude/skills/comparar-stack/stack-referencia.md`).
Direção da estimativa: levar o Orizon para a stack do Vinco. Nenhum arquivo `.env*` foi lido; nomes de variáveis vêm de `apps/web/.env.example`.

## Resumo

Alinhamento parcial: a camada de aplicação é a mesma família (Next.js App Router, React 19, TypeScript strict, ESLint 9), mas toda a camada de dados e identidade é outra (Supabase Postgres com RLS e Supabase Auth, contra Firestore e Firebase Auth), o deploy é Vercel (o Vinco saiu da Vercel) e o alvo tem um app Flutter sem equivalente.
Esforço de migração: GG, de 166 a 325 horas, puxado quase todo por banco e autenticação.
Três diferenças que mais importam: Supabase x Firebase (banco, auth, storage e e-mail de login juntos), Vercel x Docker em host próprio, e ausência total de testes no site (zero arquivos de teste contra 130 scripts no Vinco).

## Tabela comparativa

| Camada | Vinco | Orizon Pass | Classificação | Impacto | Recomendação |
|---|---|---|---|---|---|
| Runtime | Node 22.x | Node 20 (`@types/node ^20`, sem `engines`); CI usa Node 22 | Versão diferente | Baixo: nenhum uso de API específica | Alinhar ao Vinco: fixar `engines.node: 22.x` |
| Framework | Next.js ^16.3.4, App Router, webpack, `output: standalone` | Next.js 15.5.29, App Router, Turbopack padrão, `middleware.ts` | Versão diferente | Médio: no 16 o `middleware.ts` vira `proxy.ts` e o bundler muda | Alinhar ao Vinco quando o 16 estiver estável para o Supabase SSR |
| Biblioteca de UI | React ^19.3.0 | React 19.1.0 | Igual | | |
| Linguagem e tipagem | TypeScript ^5.5.4, strict, `@/*` para a raiz | TypeScript ^5, strict, `@/*` para `src/` | Igual | Só muda o alias | Manter |
| Estilo | Tailwind 3 + forms, tokens `brand`/`navy` | CSS puro em `globals.css` (334 linhas, 15 variáveis `--oz-*`), sem Tailwind | Diferente | Médio: quem vem do Vinco procura classes utilitárias que não existem | Justificar a exceção: o site hoje tem 20 componentes; vale alinhar só se o painel crescer |
| Fontes | `next/font/google` (Inter, Source Serif 4, IBM Plex Mono) | `@fontsource/poppins` e `@fontsource/oswald` importados no layout | Diferente | Baixo | Alinhar ao Vinco (`next/font` elimina pacotes) ou manter; pouco peso |
| Ícones | lucide-react | `components/Icons.tsx` próprio (SVG inline) | Diferente | Baixo | Alinhar ao Vinco se o painel passar de 20 ícones |
| Validação | Zod 4 | Regex e funções próprias em `lib/validation.ts` | Diferente | Médio: sem schema compartilhado entre tela e servidor | Alinhar ao Vinco: Zod nas server actions |
| Banco de dados | Firestore (Admin SDK + SDK web), sem schema | Supabase Postgres: 13 migrações, 1173 linhas SQL, 14 tabelas, 23 funções, 28 políticas RLS | Diferente | Alto: modelo relacional com perfis e permissões em tabelas; nada reaproveita das libs do Vinco | Manter até decidir quem opera o projeto; ver esforço |
| Autenticação | Firebase Auth, cookie de sessão | Supabase Auth via `@supabase/ssr`, middleware de sessão, 4 fluxos (entrar, criar senha, esqueci senha, primeiro acesso), 927 linhas | Diferente | Alto: identidade acoplada ao banco (`auth.users` em 5 migrações) | Idem banco: as duas migram juntas |
| Armazenamento de arquivos | Firebase Storage | Nenhum uso ainda (Supabase Storage disponível) | Ausente no alvo | Nenhum hoje | Decidir junto com o banco |
| E-mail | Nodemailer + SMTP Mailgrid, templates próprios | SMTP Mailgrid configurado dentro do Supabase Auth; 4 templates em `supabase/templates/`; sem envio transacional próprio | Diferente | Baixo: mesmo provedor, mecanismo diferente | Manter enquanto só houver e-mail de login |
| Pagamentos | Asaas + DiviPay | Nenhum | Ausente no alvo | Nenhum hoje | Quando chegar, usar o adaptador Asaas do Vinco como base |
| PDF | `@react-pdf/renderer` | Nenhum | Ausente no alvo | | |
| Testes | 130 scripts `testar-*.mjs` via `npm test` | Site: zero testes. App: 1 teste Flutter. Banco: CI aplica as migrações num Postgres vazio | Ausente no alvo | Alto: mudança em regra de negócio não tem rede | Alinhar ao Vinco: `scripts/testar-*.mjs` e `npm test` no CI |
| Lint | ESLint 9 flat config nativo | ESLint 9 via `FlatCompat` com `next/core-web-vitals` e `next/typescript` | Igual | Mesma base, formato legado | Manter; trocar para flat nativo junto com o Next 16 |
| Checagem de tipos | `npx tsc --noEmit` no CI | script `typecheck` no package.json e no CI | Igual | | |
| Build e deploy | Docker multi-stage, host próprio, `git push` não publica | Vercel (`vercel.json`), push em `main` publica produção | Diferente | Alto para operação: regras de deploy do Vinco não valem aqui | Justificar a exceção enquanto as contas forem do Gilmar; alinhar se a Laks assumir a hospedagem |
| CI | Um job: tsc, lint, test, audit, build | Quatro jobs: web (lint, typecheck, build), mobile (analyze, test), banco (migrações em Postgres 17), publicar-banco-homolog (db push no merge) | Diferente | Médio: o CI do Orizon é mais completo que o do Vinco, mas sem testes de site e sem `npm audit` | Manter e acrescentar `npm audit --omit=dev --audit-level=high` |
| Branches | dev, qa, main; PR dev para qa | homolog, main; PR em homolog; main só na Fase 1 | Diferente | Baixo | Manter |
| Ambientes | Firebase qa e prod, sem default | Supabase `orizon-homolog` (prod a criar), Vercel preview e produção | Diferente | Baixo | Manter |
| Rotinas agendadas | Scheduler no processo Next | Nenhuma | Ausente no alvo | | |
| Segurança HTTP | Headers em `next.config.mjs` | Headers em `next.config.ts` (inclui HSTS, ausente no Vinco) | Igual | O Orizon está um passo à frente | Levar o HSTS para o Vinco |
| Estrutura de pastas | Raiz plana: app, components, lib, scripts | Monorepo manual: `apps/web`, `apps/mobile`, `packages/brand`, `supabase` | Diferente | Médio: caminhos e comandos mudam de pasta | Justificar a exceção: o app Flutter exige a separação |
| Convenções | Português sem acento em código e banco | Idem (tabelas `usuario`, `perfil`, rotas `entrar`, `cadastros`) | Igual | | |
| Documentação | CLAUDE.md, AGENTS.md, DESIGN.md, PRODUCT.md, docs/ completo | README, CLAUDE.md (criado em 27/11), `docs/homologacao.md`, `packages/brand/README.md` | Ausente no alvo (parcial) | Médio: sem briefing, spec, prd nem workflows | Alinhar ao Vinco: criar `docs/spec.md` e `docs/workflows.md` antes da Fase 1 |
| Gestão de segredos | `.env.local` + `service-account.json`, só runtime | `.env.local` com 4 variáveis; `SUPABASE_SERVICE_ROLE_KEY` só no servidor | Igual | Mesma disciplina | Manter |
| Marca | Tokens no `tailwind.config.ts` | `packages/brand` com tokens e logos, fonte única | Só no alvo | O Orizon resolve melhor | Levar a ideia para o Vinco |
| Mobile | Nenhum | Flutter 3.14, `supabase_flutter`, 3 arquivos Dart, 143 linhas, flavors homolog e prod | Só no alvo | Fora da comparação | Fora de escopo |

## Esforço de migração (Orizon para a stack do Vinco)

| Camada | O que migra | Números medidos | Tamanho | Mín (h) | Máx (h) |
|---|---|---|---|---|---|
| Banco de dados | Modelar 14 tabelas relacionais em coleções Firestore, reescrever 23 funções SQL e 28 políticas RLS em regras e código servidor, trocar 11 tabelas acessadas por `.from()` e 9 chamadas `.rpc()` | 27 arquivos tocam Supabase (2141 linhas de 5205 no site), 1173 linhas SQL | GG | 80 | 160 |
| Autenticação e e-mail de login | Supabase Auth para Firebase Auth: middleware de sessão, cliente admin, 4 fluxos de tela, 4 templates de e-mail para Nodemailer + Mailgrid, perfis ligados a `auth.users` em 5 migrações | 927 linhas em 12 arquivos, 6 arquivos de server actions dependem da sessão | G | 40 | 80 |
| Build e deploy | Sair da Vercel: `output: standalone`, Dockerfile multi-stage, host próprio, variáveis no host, remover `vercel.json` e o fluxo preview por branch | 2 arquivos de config, 1 job de CI, 1 ambiente de homologação a recriar | M | 8 | 16 |
| CI | Reduzir ao modelo do Vinco (sem job de banco e sem db push), acrescentar audit e testes | 1 workflow, 4 jobs | P | 4 | 8 |
| Framework (Next 15 para 16) | `middleware.ts` para `proxy.ts`, revisar `@supabase/ssr` ou seu substituto, bundler, flat config nativo do ESLint | 55 arquivos TS/TSX, 8 páginas | M | 8 | 16 |
| Estilo | CSS puro para Tailwind 3 + forms, tokens de `packages/brand` no `tailwind.config` | 334 linhas de CSS, 15 variáveis, 20 componentes TSX | M | 16 | 24 |
| Fontes | `@fontsource` para `next/font/google` | 6 imports em 1 arquivo | P | 2 | 4 |
| Ícones | `Icons.tsx` para lucide-react | 1 arquivo, usos espalhados em cerca de 20 componentes | P | 4 | 8 |
| Validação | Regex e funções próprias para Zod 4 nas 6 server actions | 1 arquivo de regras, 6 arquivos de ações | P | 4 | 8 |
| Runtime | Fixar Node 22 | 1 linha no package.json | P | 0 | 1 |
| **Total** | | | **GG** | **166** | **325** |

Fora do total:

- Mobile Flutter (Só no alvo). Se o banco migrar para Firebase, os 2 arquivos Dart que usam `supabase_flutter` precisam ir para `firebase_auth` e `cloud_firestore`: P, 4 a 8 h, mas só nesse cenário.
- Testes (Ausente no alvo): criar a base `scripts/testar-*.mjs` é M, 8 a 24 h, e é recomendado independentemente de migrar.
- Estrutura monorepo: não migra, o Flutter justifica.

As três camadas que mais pesam: banco (até 160 h), autenticação (até 80 h) e estilo (até 24 h). Banco e auth somam 72% a 74% do total e não se separam: o Supabase Auth vive no mesmo Postgres que os perfis.

Riscos que estouram a estimativa:

- Zero testes no site: toda a regressão da migração seria manual.
- Perfis e permissões hoje são RLS no banco. Firestore não tem joins nem políticas por linha equivalentes: a lógica de permissão (`usuario_perfil`, `permissao`, `funcionalidade`) vai inteira para código servidor, e isso costuma crescer no meio do caminho.
- Contas Supabase, Vercel e Mailgrid são do Gilmar: migrar stack é também migrar propriedade e operação.
- Fator que reduz risco: ainda não há produção nem dados reais (só homologação), então migração de dados e usuários logados não entram agora. Depois da Fase 1 esse custo aparece e o total sobe.

Faseamento possível: (1) itens P e M de aplicação (Node 22, Zod, fontes, ícones, Next 16) em 18 a 37 h, sem tocar em dados; (2) deploy e CI, 12 a 24 h; (3) banco e auth juntos, 120 a 240 h, só se a decisão de operar o projeto na stack Laks for tomada.

**Veredito original (27/11/2026, manhã):** manter a stack atual; se a Laks for assumir a operação de longo prazo, decidir antes da Fase 1, porque sem dados em produção o custo é o menor que vai ser.

**Decisão de Adriano (27/11/2026):** a Laks assume o controle do projeto e não há dados de produção, então a migração para a stack Laks está decidida. Caminho: reescrever em cima deste repositório, não recriar do zero.

**Atualização de 28/11/2026:** o Gilmar mesclou 7 PRs a mais (Catálogo com 2 tabelas e 3 telas, Patrocinadores com 1 tela, `docs/specs`) e parou de mexer até a Laks entregar. Números atuais: 66 arquivos TS/TSX (6707 linhas), 32 tocam Supabase (2474 linhas), 16 tabelas, 24 funções, 31 políticas, 1600 linhas SQL. Estimativa recalculada: reescrever 160 a 320 h (recriar seria 192 a 376 h); banco e auth passam de 110 a 220 h para 130 a 260 h. Com o Gilmar parado, a ordem das fases foi invertida: banco e auth primeiro, base junto, deploy e CI por último. Plano em [migracao/README.md](migracao/README.md).

## O que o alvo tem que o Vinco não tem

- App mobile Flutter com flavors por ambiente e bundle ids separados.
- `packages/brand` como fonte única de marca (tokens e logos) compartilhada entre site e app.
- Migrações versionadas e CI que as aplica num banco vazio a cada PR, mais `db push` automático em homologação.
- Header HSTS.
- Separação de ambientes por branch com preview automático na Vercel.

## Divergências entre docs e código do próprio alvo

- `README.md` manda rodar `npx supabase start` na raiz, mas não existe `supabase/config.toml`; o comando não inicia o stack local sem ele.
- `docs/homologacao.md` cita `homolog.orizonsportss.com.br` como endereço previsto, não confirmado em nenhum arquivo de configuração.
- Nenhum `engines.node` no `package.json` do site, enquanto o CI fixa Node 22.

## Próximos passos

1. Feito em 28/11/2026: documentação (`briefing`, `spec`, `prd`, `workflows`), plano em `docs/migracao/` e base de testes (`scripts/testar-regras.mjs`, `npm test`).
2. Fase 1 da migração (banco e auth): seguir `docs/migracao/01-banco-auth.md`, começando pela camada de acesso (`lib/acesso.ts`) e por `usuarios`.
3. Código x link no login decidido em 28/11 (código). Resta validar com o Gilmar o modelo de negócio e a importação de atletas (`docs/prd.md`).
4. Definir com Adriano: nomes dos projetos Firebase, host de produção da Laks e dono do repositório no GitHub (itens do `06-checklist-corte.md`).

## Ressalvas

- A referência é a stack do Vinco em 27/11/2026 e precisa ser recapturada quando o Vinco mudar.
- Stack diferente não é erro, é diferença. Várias escolhas do Orizon (RLS, migrações versionadas, HSTS, brand package) são melhores que as do Vinco.
- As horas são ordem de grandeza para decisão interna, de um dev que já conhece o Vinco, sem migração de dados de produção nem homologação. Não é orçamento ao cliente.

## O que eu mudaria

1. **Não migrar banco e auth agora.** Problema: 120 a 240 h para trocar uma camada que funciona num projeto de 5 mil linhas. Por que importa: é dinheiro que não vira funcionalidade. Alternativa: tratar Supabase como segunda stack aceita da Laks e documentar as regras dela no CLAUDE.md da raiz. É a que eu escolheria.
2. **Testes antes de qualquer outra coisa.** Problema: zero testes no site. Por que importa: qualquer mudança de stack ou de regra vira regressão silenciosa. Alternativa: `scripts/testar-*.mjs` no padrão do Vinco, começando por `clienteRegras.ts`, `fornecedorRegras.ts` e `usuarioRegras.ts`, que já são `.ts` puros.
3. **Levar duas coisas do Orizon para o Vinco.** Problema: a comparação só olha numa direção. Por que importa: HSTS e o `packages/brand` resolvem lacunas reais do Vinco. Alternativa: duas tarefas P no Vinco, 2 a 4 h cada.
