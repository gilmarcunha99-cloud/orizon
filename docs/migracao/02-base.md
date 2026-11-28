# Fase 2 · Base

Tamanho: M, 18 a 37 h. Pré-requisito: fase 1 concluída (ou, para as tarefas marcadas "junto", a tarefa da fase 1 que reescreve o mesmo arquivo). Nenhum dado é tocado nesta fase.

## Tarefas

| # | Tarefa | Arquivos | Depende de | Tam. | Horas | Verificação |
|---|---|---|---|---|---|---|
| 2.1 | **Node 22**: `engines.node: "22.x"` e `@types/node ^22` | `apps/web/package.json` | nada; pode ser feita no primeiro PR da fase 1 | P | 0,5 a 1 | `npm ci` e CI verdes |
| 2.2 | **Next 16**: `next ^16`, `eslint-config-next ^16`, `react` e `react-dom` ^19.3; `middleware.ts` vira `proxy.ts`; `next dev --webpack` e `next build --webpack` como no Vinco; `AGENTS.md` do Next copiado para a raiz de `apps/web` (o Vinco tem um; ele avisa que as APIs mudaram) | `package.json`, `src/proxy.ts`, `next.config.ts`, `AGENTS.md` | 1.4 (o middleware já foi reescrito) | M | 8 a 16 | `npm run build`; as 10 telas e os 4 fluxos de login em homologação; `lint` sem regra desligada além das três do React 19 que o Vinco desliga |
| 2.3 | **Zod 4 nas server actions**: um schema por `*Regras.ts` (`usuarioSchema`, `clienteSchema`, `fornecedorSchema`, `patrocinadorSchema`, `itemSchema`, `perfilSchema`, `subtipoSchema`) com as mesmas mensagens dos specs; a função `validar` de cada action vira `schema.safeParse`; `error.issues` (não `.errors`) | `*Regras.ts`, `acoes*.ts` | junto com 1.8 a 1.11 quando a action é reescrita | M | 8 a 12 | `scripts/testar-regras.mjs` passa a testar os schemas; mensagens iguais às tabelas de validação dos specs |
| 2.4 | **`next/font`**: Poppins (400 a 700) e Oswald (500, 600) via `next/font/google`; remover `@fontsource/*` | `app/layout.tsx`, `globals.css`, `package.json` | 2.2 | P | 2 a 4 | tela igual; `package.json` sem `@fontsource` |
| 2.5 | **lucide-react**: substituir `components/Icons.tsx` (ArrowIcon, MailIcon, CheckIcon e os demais) pelos ícones equivalentes | `components/Icons.tsx` e quem importa | 2.2 | P | 4 a 8 | `Icons.tsx` apagado; `grep -r "components/Icons"` vazio |
| 2.6 | **ESLint flat nativo**: `defineConfig` + `eslint-config-next/core-web-vitals`, sem `FlatCompat`; `globalIgnores` | `eslint.config.mjs`, `package.json` (sem `@eslint/eslintrc`) | 2.2 | P | 1 a 2 | `npm run lint` |
| 2.7 | **Tailwind 3 (opcional)**: `tailwind.config.ts` com os tokens de `packages/brand/tokens/tokens.json` como cores e fontes do tema; `@tailwindcss/forms`; migrar uma tela por vez começando pelas de login; `globals.css` encolhe a cada tela | `tailwind.config.ts`, `postcss.config.js`, `globals.css`, telas | 2.2 | M | 16 a 24 | não entra no total desta fase: é decisão de Adriano depois da fase 3, tela a tela |

Total: 18 a 37 h. A tarefa 2.7 não será feita (decisão de Adriano em 28/11/2026: o CSS puro com variáveis `--oz-*` já atende; Tailwind é só outra forma de escrever CSS e custaria 16 a 24 h sem ganho para o usuário).

## Ordem sugerida

2.1 no primeiro PR da fase 1. 2.3 distribuída pelas tarefas 1.8 a 1.11. Depois da fase 1: 2.2 → 2.6 → 2.4 → 2.5. 2.7 fora.

## Riscos

- **Next 16 e Firebase Admin no bundle Edge.** O Vinco precisou de um alias no webpack para não arrastar `firebase-admin` para o runtime Edge via `instrumentation.ts`. O Orizon não tem `instrumentation.ts` hoje; se ganhar (scheduler), copiar a solução do `next.config.mjs` do Vinco.
- **`serverExternalPackages`.** `firebase-admin` precisa estar na lista em `next.config`, como no Vinco.
- **Regras experimentais do React 19.** O `eslint-config-next` 16 liga regras que geram falso positivo; o Vinco desliga três (`react-hooks/set-state-in-effect`, `refs`, `static-components`). Desligar as mesmas, não outras.

## Fora desta fase

Mudança visual (cor, espaçamento, componente) além do que o Tailwind obrigar em 2.7; qualquer funcionalidade nova.

## Andamento

| Tarefa | Data | Situação |
|---|---|---|
| 2.1 | 28/11/2026 | Pronta, na branch `migracao/stack`: `engines.node` 22.x, `@types/node` ^22; `serverExternalPackages: ["firebase-admin"]` no `next.config.ts` (risco listado acima, resolvido antes do Next 16). |
| 2.3 | 28/11/2026 | Pronta. Zod 4 (`lib/entrada.ts`): toda entrada das server actions passa por um schema (`usuarioSchema`, `clienteSchema`, `fornecedorSchema`, `patrocinadorSchema`, `itemSchema`, `perfilSchema`, `subtipoSchema`, `permissoesSchema`) com as regras dos specs via `superRefine`; formato errado sai como "Dados inválidos. Recarregue a página e tente de novo." (nunca a mensagem do Zod em inglês) e campos a mais são descartados. Os schemas ficam em `src/lib/*.ts`, ao lado da regra de cada tela, e não nos `*Regras.ts` como o plano previa: a validação mudou para lá na fase 1. `scripts/testar-entradas.mjs` (4 casos). |
| 2.2 | 28/11/2026 | Pronta. Next 16.4.6, React 19.3.1, `eslint-config-next` 16; `src/middleware.ts` virou `src/proxy.ts` (função `proxy`); `next dev --webpack` e `next build --webpack` como no Vinco; `AGENTS.md` do Next em `apps/web`. O Next ajustou o `tsconfig.json` sozinho (`jsx: react-jsx`). Conferido com `next start`: `/entrar` 200, rotas protegidas indo para `/entrar`, cabeçalhos de segurança presentes. |
| 2.6 | 28/11/2026 | Pronta junto com a 2.2 (o `eslint-config-next` 16 não funciona mais pelo `FlatCompat`): `defineConfig` com `core-web-vitals` e `typescript`, `globalIgnores`, só as três regras do React 19 desligadas como no Vinco; `@eslint/eslintrc` saiu; `npm run lint` agora roda em `.` e passa a cobrir os scripts. |
| 2.4 | 28/11/2026 | Pronta. Poppins (400 a 700) e Oswald (500, 600) por `next/font/google` no `layout.tsx`, ligadas às variáveis `--oz-font` e `--oz-font-section` do `globals.css`; `@fontsource/*` saiu. Conferido no Chrome: tela igual, Poppins carregada. |
| 2.5 | 28/11/2026 | Pronta. Ícones do lucide-react; `components/Icons.tsx` ficou como uma camada fina com os mesmos nomes, tamanhos e cores (agora das variáveis da marca, não mais em hexadecimal no código), em vez de apagado: as telas não mudaram de import e a regra de cor fica num lugar só. |
