# Migração de stack · Orizon Pass

Plano para levar o Orizon Pass da stack atual (Next 15, Supabase Postgres e Auth, Vercel) para a stack padrão da Laks (Next 16, Firebase Firestore, Auth e Storage, Nodemailer + Mailgrid, Docker em host próprio, testes em `scripts/testar-*.mjs`). Referência da stack alvo: `~/.claude/skills/comparar-stack/stack-referencia.md` (Vinco, 27/11/2026). Ponto de partida: branch `homolog`, commit `b68a624` (28/11/2026).

## Objetivo

Ao final, o site e o app rodam só em Firebase, publicados pela Laks, com as mesmas 10 telas e as mesmas regras que estão no ar hoje (ver [../specs/](../specs/README.md)), cobertos por testes, e o Supabase e a Vercel estão desligados.

## Premissas

1. **Sem dados de produção.** A homologação é recriada do zero com os dados de referência (perfis, sub-tipos, funcionalidades, permissões iniciais, termos 1.0). Nenhum script de carga.
2. **Gilmar parado.** Desde 28/11/2026 ele não mexe no repositório até a entrega. Nenhuma funcionalidade nova entra durante a migração ([04-congelamento.md](04-congelamento.md)).
3. **Reescrever, não recriar.** O monorepo `apps/web`, `apps/mobile`, `packages/brand` fica. Telas, regras puras, CSS, brand e CI sobrevivem; a camada de dados e identidade é reescrita.
4. **Supabase continua funcionando até o corte.** A `homolog` publicada na Vercel segue no ar com Supabase enquanto a fase 1 avança em branches `migracao/*`. Não misturar os dois provedores na mesma tela.
5. **Velocidade.** Com ninguém em paralelo, a ordem é por tamanho e dependência, não por risco: o banco e a autenticação primeiro, porque são 70% do custo e tudo o mais depende deles.
6. **Testes antes.** A base `scripts/testar-*.mjs` existe desde 28/11 e cada tarefa que mexe em regra acrescenta ou ajusta um teste.

## Fases e ordem

| Fase | Arquivo | Conteúdo | Horas |
|---|---|---|---|
| 1 | [01-banco-auth.md](01-banco-auth.md) | Firestore, Firebase Auth, e-mails por Nodemailer, 24 funções do banco em código servidor, webhook do Mailgrid, app Flutter, páginas de termos | 168 a 278 |
| 2 | [02-base.md](02-base.md) | Node 22, Next 16, Zod, `next/font`, lucide-react, ESLint flat nativo | 18 a 37 |
| 3 | [03-deploy-ci.md](03-deploy-ci.md) | Dockerfile, host da Laks, CI no modelo do Vinco, fim da Vercel | 12 a 24 |
| | [05-mapeamento-firestore.md](05-mapeamento-firestore.md) | Coleção por coleção: campos, id, índices, regras, função TypeScript que substitui cada função SQL | referência |
| | [06-checklist-corte.md](06-checklist-corte.md) | O que precisa estar pronto para desligar o Supabase e a Vercel | referência |
| **Total** | | | **198 a 339** |

Escala de tamanho (a mesma da skill `comparar-stack`): P até 8 h, M de 8 a 24 h, G de 24 a 80 h, GG acima de 80 h. Horas de um dev que já conhece o Vinco. Ordem de grandeza para decisão, não orçamento.

Parte da fase 2 entra junto com a fase 1 nos arquivos que já estão sendo reescritos (Zod nas server actions novas, por exemplo). A fase 3 fica por último de propósito: a Vercel segura a homologação com Firebase sem custo adicional, e o Dockerfile só precisa existir no corte.

## Critérios de pronto

**Fase 1 pronta quando:** as 10 telas funcionam em homologação apontando para o Firebase; login, esqueci senha e convite funcionam com e-mail real pelo Mailgrid; `npm test` cobre as regras puras e as funções de acesso; `supabase/` ainda existe no repositório mas nenhum arquivo em `apps/` o importa; o app Flutter abre e autentica no Firebase.

**Fase 2 pronta quando:** `engines.node` 22, Next 16 com `proxy.ts`, Zod em todas as server actions, sem `@fontsource` nem `Icons.tsx`, ESLint flat nativo, `typecheck`, `lint`, `build` e `test` verdes.

**Fase 3 pronta quando:** imagem Docker roda no host da Laks em homologação, CI de um job verde, `vercel.json` removido, Vercel desligada, pasta `supabase/` removida, `README.md` e `docs/homologacao.md` reescritos.

**Migração pronta quando:** todos os itens de [06-checklist-corte.md](06-checklist-corte.md) marcados.

## Como trabalhar

- Decisão de Adriano em 28/11/2026: **um único PR no fim**, da branch `migracao/stack` (criada a partir de `homolog`) para `homolog`. O Gilmar não acompanha durante a migração. Commits locais por tarefa nessa branch, sem push até o fim, para ter ponto de volta. `git add` seletivo.
- Homologação: Claude faz, revisa e refaz sozinho até cada tela estar perfeita contra o spec, sem chamar Adriano. Adriano só entrega credenciais e revisa textos jurídicos.
- Antes de cada commit de tarefa: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build` em `apps/web`; `flutter analyze` e `flutter test` quando o app for tocado.
- Cada tarefa que muda regra ou fluxo atualiza o spec da tela em `docs/specs/` e, quando muda modelo ou stack, `docs/spec.md`. Cada tarefa concluída é marcada no arquivo da fase com a data.
- Segredos: `.env.local` e `service-account.json` nunca entram no repositório. Claude não digita chave; os valores são de Adriano.
- Texto em português do Brasil, sem travessão nem meia-risca.
