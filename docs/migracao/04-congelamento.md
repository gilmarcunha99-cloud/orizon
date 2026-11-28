# Congelamento do repositório durante a migração

Decisão de Adriano em 28/11/2026: o Gilmar não mexe no repositório até a Laks entregar a migração. A Laks trabalha sozinha, na ordem de [README.md](README.md), no ritmo mais rápido possível, num único PR no fim; o Gilmar não acompanha o andamento.

## O que vale enquanto durar

1. **Nenhuma funcionalidade nova.** Nem tela, nem tabela, nem campo. Pedido novo do Gilmar vai para uma lista de espera em `docs/specs/README.md` (seção "Depois da migração"), com data, e é feito já na stack nova.
2. **Nenhuma migração SQL nova** em `supabase/migrations/`. A última é `20261128090000_patrocinadores.sql`. O mapeamento em [05-mapeamento-firestore.md](05-mapeamento-firestore.md) parte dela.
3. **Correção urgente em homologação** (algo que impede o Gilmar de mostrar o sistema): branch `correcao/<assunto>` a partir de `homolog`, mudança mínima na stack atual, PR, e a mesma correção é replicada na branch da migração que toca o arquivo. Registrar no PR da migração.
4. **Branches**: toda a migração em `migracao/<assunto>`, PR em `homolog`, nunca commit direto. `main` não muda.
5. **Specs**: `docs/specs/*` são a referência de comportamento. A migração não muda regra de tela; se precisar (ex.: código x link no login), a mudança é registrada no spec com data e a decisão de quem aprovou.
6. **Homologação no ar**: a `homolog` publicada na Vercel continua com Supabase até o corte, para o Gilmar poder mostrar o sistema. O Firebase de homologação é usado pela Laks em `localhost` e, quando a fase 1 estiver inteira, pela própria `homolog` na Vercel (troca de variáveis), antes do host próprio na fase 3.

## O que o Gilmar precisa fazer

- Nada no código. Responder as hipóteses marcadas em [../prd.md](../prd.md) (modelo de negócio, importação de atletas) quando perguntado.
- Entregar ou autorizar: acesso ao Mailgrid (ou criação de conta da Laks), decisão sobre o domínio, e se o repositório muda de dono no GitHub (item do [06-checklist-corte.md](06-checklist-corte.md)).

## Fim do congelamento

Quando todos os itens de [06-checklist-corte.md](06-checklist-corte.md) estiverem marcados. A partir daí o Gilmar volta a mesclar PRs, já na stack nova, seguindo o `CLAUDE.md` do repositório e a regra dele de atualizar o spec no mesmo PR.
