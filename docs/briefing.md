# Briefing · Orizon Pass

> Nome do produto: **Orizon Pass**. Marca: **Orizon Sports** (tokens e logos em `packages/brand`). Repositório do Gilmar no GitHub (`gilmarcunha99-cloud/orizon`), clonado pela Laks em 27/11/2026. Estado descrito: branch `homolog`, commit `b68a624` (28/11/2026).

## O que é

Plataforma da Orizon Sports para gestão de eventos esportivos (corridas de rua e beach tênis), em duas frentes:

1. **Site e painel administrativo** (Next.js): login, configuração da plataforma (perfis, sub-tipos, permissões) e cadastros (usuários, clientes, fornecedores, patrocinadores, catálogo de serviços, mercadorias e equipamentos). É o que existe hoje.
2. **App Orizon Pass** (Flutter, Android e iOS): login com digital, autocadastro de Visitante, inscrições e credenciamento. Hoje é uma tela provisória que só confirma o ambiente.

O painel é organizado em quatro módulos numerados (Plataforma, Cadastros, Eventos, Financeiro). Na Fase 1, Plataforma tem 3 telas e Cadastros tem 7; as demais funcionalidades aparecem no menu como espaço reservado. A lista por tela está em [specs/02-tela-principal.md](specs/02-tela-principal.md).

## Quem usa

Todos os usuários são da Orizon. Cliente, fornecedor e patrocinador são cadastros ligados aos eventos, sem login próprio (o contato do patrocinador vai receber convite no futuro, perfil Patrocinador).

| Perfil | Participação | Papel |
|---|---|---|
| **Admin** | Permanente | Acesso total. Configura perfis, sub-tipos e permissões. Único que vê o módulo Plataforma |
| **Diretor(a)** | Permanente | Visão geral e aprovações de todos os eventos |
| **Organizador(a)** | Permanente | Monta e conduz os eventos |
| **Coordenador(a)** | Permanente | Coordena uma área (sub-tipos: Operações, Marketing, Infraestrutura) |
| **Auxiliares** (`terceiros`) | Permanente | Apoio fixo da Orizon nos eventos (sub-tipos: Auxiliar de MKT, OPE, INFRA) |
| **Staff** | Eventual | Equipe contratada para o dia do evento; faz o credenciamento |
| **Árbitro(a)** | Eventual | Arbitragem e resultados da prova |
| **Atleta** | Não se aplica | Participa das provas. Entra só pelo celular ou pela planilha de inscrições, nunca pela tela web |
| **Patrocinador** | Não se aplica | Acompanha as ações do seu patrocínio e cadastra a própria equipe (Staff) por evento |
| **Visitante** | Não se aplica | Público. Autocadastro só pelo celular (o primeiro acesso web foi pausado em 27/11) |

Os dez perfis acima são "do sistema": não podem ser apagados nem mudar de código. O Admin pode criar perfis livres, que funcionam só pela matriz de permissões. Cada pessoa tem **um** perfil (regra de 27/11/2026); o que ela faz em cada evento é outra coisa (papel no evento).

## Modelo de negócio

Ainda não está no código. Pistas: funcionalidades previstas de Contratos, Inscrições, Kit, Orçamento, Contas a pagar e a receber, Prestação de contas, integração ASAAS e WhatsApp (todas sem tela). O fornecedor tem categorias, itens oferecidos (sem preço), meios de pagamento e dados bancários porque o orçamento do evento vai cotar e o Financeiro vai pagar. O patrocinador tem participação (cota e marca, ou estande) porque cota, valor e contrapartidas ficam no evento.

**Hipótese a validar com o Gilmar:** a Orizon é a organizadora dos eventos e cobra dos clientes (empresas que contratam o evento), dos patrocinadores (cotas) e dos atletas (inscrições). A plataforma é interna à Orizon, não um SaaS para terceiros.

## Papel da Laks

A partir de 27/11/2026 o projeto passa a ser **controlado pela Laks**. Hoje as contas Supabase, Vercel e Mailgrid são do Gilmar; o repositório também. Com a decisão de migração (abaixo), banco, autenticação e hospedagem passam para a stack padrão da Laks e para contas operadas pela Laks. Dono do repositório no GitHub e do domínio: decisão pendente.

**Congelamento (28/11/2026):** o Gilmar não mexe mais no repositório até a Laks entregar a migração. A partir do início da migração a Laks trabalha sozinha e no ritmo mais rápido possível. Regras em [migracao/04-congelamento.md](migracao/04-congelamento.md).

## Decisão de migração: reescrever, não recriar

A análise em [analise-stack.md](analise-stack.md) mediu a distância entre o Orizon e a stack padrão da Laks (a do Vinco: Next 16, Firebase Firestore, Auth e Storage, Tailwind, Zod, Nodemailer + Mailgrid, Docker em host próprio, testes em `scripts/testar-*.mjs`). Adriano decidiu em 27/11/2026 levar o Orizon para essa stack. Não há dados de produção nem usuários reais: só homologação, que pode ser recriada do zero.

Dois caminhos foram comparados com os números do repositório em `b68a624` (66 arquivos TS/TSX, 6707 linhas no site):

| | Reescrever em cima do repositório | Recriar do zero a partir do padrão Vinco |
|---|---|---|
| O que sobrevive | 34 arquivos sem Supabase (cerca de 4200 linhas): 17 telas e formulários TSX, 6 arquivos de regras puras, validação, CSS, componentes, `packages/brand`, app Flutter, templates de e-mail, CI, `docs/specs`, histórico de 28 PRs | Os mesmos arquivos, copiados à mão para a estrutura nova; histórico perdido |
| O que é descartado | 15 migrações SQL (1600 linhas), 31 políticas RLS, `lib/supabase`, middleware de sessão, `vercel.json` | Idem |
| O que é reescrito | Camada de dados e identidade: 32 arquivos (2474 linhas) e 24 funções do banco | Idem, mais a remontagem: scaffold, monorepo x raiz plana, CI dos 3 jobs, Flutter, brand, Dockerfile |
| Obriga trocar CSS por Tailwind | Não (pode vir depois) | Sim, se o scaffold do Vinco for adotado inteiro |
| Estimativa | 198 a 339 h | 230 a 395 h |

**Escolha: reescrever em cima do repositório atual.** A camada que precisa mudar é a mesma nos dois caminhos; recriar só acrescenta remontagem e perde histórico. O monorepo `apps/web`, `apps/mobile`, `packages/brand` fica.

**Ordem das fases (decidida em 28/11/2026, com o Gilmar parado):** começar pelo que pesa, sem nada em paralelo que exija convivência.

1. **Banco e autenticação** (168 a 278 h): Firestore no lugar do Postgres, Firebase Auth no lugar do Supabase Auth, e-mails de login por Nodemailer + Mailgrid, 24 funções do banco viram código servidor. Mobile troca `supabase_flutter` por Firebase. A Vercel continua publicando a homologação durante esta fase.
2. **Base** (18 a 37 h): Node 22 fixado, Next 16, Zod nas server actions, `next/font`, lucide-react. Parte entra junto com a fase 1 nos arquivos que já estão sendo reescritos.
3. **Deploy e CI** (12 a 24 h): Dockerfile multi-stage, host próprio da Laks, CI no modelo do Vinco, fim da Vercel e do job de migrações. Última porque a Vercel segura a homologação até aqui.

Base de testes `scripts/testar-*.mjs` criada antes de tudo, começando pelos `*Regras.ts` (feito em 28/11). Plano detalhado em [migracao/README.md](migracao/README.md).

## Domínio do produto

- Site: imagem Docker no host da Laks (o mesmo do Vinco), a partir da migração. Até o corte, a homologação antiga segue no endereço da Vercel do Gilmar. Domínios de homologação e produção: Adriano envia.
- E-mail de acesso: Mailgrid da Laks, remetente `orizon@laks.net.br`, nome "Orizon Pass" (decisão de 28/11/2026). Antes da produção, trocar para o domínio da Orizon com SPF e DKIM.
- App: bundle `br.com.orizon.pass` (produção) e `br.com.orizon.pass.hml` (homologação), flavors Flutter.
- Marca: azul `#003E49` (Deep Horizon Blue), laranja `#E48519` (Energy Pulse Orange), fontes Poppins e Oswald. Fonte única em `packages/brand`.

## Migração de stack: fase 1 concluída (28/11/2026)

Na branch `migracao/stack` o código já roda em Firebase (Firestore e Authentication), com e-mail pelo Mailgrid da Laks, Zod nas ações, termos e privacidade publicados e o app Flutter no Firebase. 12 scripts de teste com banco falso e as regras do Firestore testadas no emulador. As telas foram homologadas na máquina contra os emuladores. Falta o projeto Firebase real (credencial do Adriano), as fases 2 e 3 e o PR único em `homolog`. Andamento em [migracao/01-banco-auth.md](migracao/01-banco-auth.md).

## Status atual

**Fase 1 em homologação. Sem produção.** Branch `homolog` com 28 PRs mesclados entre 26 e 28/11/2026, `main` ainda com o protótipo estático. Existe hoje:

- Login com e-mail e senha, "esqueci minha senha" por código (hoje link, até o SMTP), criação de senha por convite. Primeiro acesso web pausado: redireciona para o login
- Painel com menu por módulo filtrado pela matriz de permissões; a primeira funcionalidade liberada abre direto
- Plataforma: 1.3 Perfis, 1.4 Sub-Tipo, 1.5 Permissões
- Cadastros: 2.1 Usuários (ficha completa, ficha do atleta, convite por e-mail), 2.2 Clientes, 2.3 Fornecedores (com itens oferecidos), 2.4 Patrocinadores, 2.6 Serviços, 2.7 Mercadorias, 2.8 Equipamentos. Cadastro único de empresa por CNPJ/CPF, situação por papel
- Auditoria de toda gravação em `log_auditoria`, somente inserção
- Banco com 16 tabelas, 24 funções e 31 políticas RLS em 15 migrações. CI aplica as migrações num Postgres vazio a cada PR; o `db push` automático em homologação **não está ativo** (segredos do GitHub não cadastrados), as migrações são aplicadas à mão no SQL Editor
- Admin de homologação: e-mail do Gilmar
- `docs/specs/`: um spec por funcionalidade no ar, com as decisões do Gilmar datadas
- App Flutter com tema da marca e tela provisória

Não existe: evento com tela (só a tabela mínima), inscrições, importação de planilha, check-in, 2.5 Grupo/Assessoria, 2.9 Locais/Arenas, financeiro, integração ASAAS ou WhatsApp, páginas `/termos` e `/privacidade`, produção. Testes do site: só `scripts/testar-regras.mjs`, criado em 28/11.

Ver [spec.md](spec.md) para o inventário técnico, [prd.md](prd.md) para as regras e invariantes, [workflows.md](workflows.md) para os fluxos transversais e [specs/](specs/README.md) para cada tela.
