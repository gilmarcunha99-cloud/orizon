# Workflows · Orizon Pass

> Fluxos transversais do sistema em 28/11/2026 (branch `homolog`, commit `b68a624`): autenticação, montagem do painel e permissões, o caminho comum de gravação dos cadastros, operação e deploy. O passo a passo de cada tela (campos, botões, mensagens) está em [specs/](specs/README.md). "Grava em X" significa a tabela X do Supabase Postgres; na migração, ver [migracao/05-mapeamento-firestore.md](migracao/05-mapeamento-firestore.md).

## 1. Autenticação

### 1.1 Login (`/entrar`)

```
Abre /entrar (sem sessão; com sessão o middleware manda para /inicio)
  → LoginForm valida e-mail (regex) e senha não vazia
  → signInWithPassword no Supabase Auth, direto do navegador
      • erro → mensagem traduzida (authErrorMessage)
      • ok → /inicio
  → /inicio carrega o painel e redireciona para a primeira funcionalidade liberada
      • nenhum módulo liberado → "Nenhum módulo liberado"
```

URL com `#access_token=` ou `#error_code=` (link padrão do Supabase caindo no Site URL) é encaminhada para `/criar-senha` com o fragmento.

### 1.2 Esqueci minha senha (`/esqueci-senha`, 3 etapas)

```
e-mail → resetPasswordForEmail (segue sempre, não revela cadastro; 429 → "Muitas tentativas")
código de 6 dígitos → verifyOtp(type "recovery"); reenvio após 60 s
nova senha + repetição → updateUser({ password })
"Senha redefinida" → /inicio
```

**Hoje** o e-mail chega só com link (SMTP do Mailgrid não ligado); o link cai em `/criar-senha` e segue pelo caminho de 1.3.

### 1.3 Criar senha por convite (`/criar-senha`)

```
link com token_hash → verifyOtp(type "invite") automático → etapa senha
link padrão (#access_token) → setSession → etapa senha
sem token → e-mail que recebeu o convite + código → verifyOtp(type "invite")
nova senha + repetição → updateUser({ password }) → "Senha criada" → /inicio
```

Link expirado ou usado: o novo convite sai pela ficha do usuário (2.1, botão "Enviar convite").

### 1.4 Primeiro acesso de Visitante

**Pausado na web** desde 27/11: `/primeiro-acesso` redireciona para `/entrar`. O componente `PrimeiroAcessoFlow` (e-mail, código, senha, dados pessoais, aceite de termos gravado em `consentimento` com origem `web`) fica guardado para o celular.

### 1.5 Sair

Rodapé da Sidebar → server action `sair` → `signOut` → `/entrar`.

## 2. Painel e permissões

### 2.1 Montagem do menu (toda requisição autenticada)

```
layout (painel) → carregarPainel (cache por requisição)
  → auth.getUser
  → usuario + usuario_perfil(perfil); funcionalidade ordenada
      • erro de banco → lança (a tela mostra a falha, nunca "sem perfil")
  → admin: todas as funcionalidades
    outros: permissao where perfil in (perfis) and acao = 'ver'
  → módulos Plataforma (só admin), Cadastros, Eventos, Financeiro
      • numeração 1.1, 1.2… 2.1… pela ordem dentro do módulo
      • módulo sem item liberado não aparece
  → nomes de perfil lidos de perfil (como o Admin definiu em 1.3)
```

### 2.2 Abrir uma funcionalidade (`/m/[codigo]`)

Localiza o item no painel do usuário (não liberado → 404). Telas construídas: perfis, sub-tipos, permissões, usuários, clientes, fornecedores, patrocinadores, serviços, mercadorias, equipamentos. Para cadastros a página consulta `pode(codigo, 'criar')` e `pode(codigo, 'editar')` e a tela mostra ou esconde botões. Funcionalidade sem tela mostra o espaço reservado.

### 2.3 Como uma permissão vale

Admin salva a matriz em 1.5 (`salvar_permissoes`, tudo ou nada, auditado). No próximo request de quem tem o perfil, `carregarPainel` recalcula o menu e cada função do banco (`pode`) e cada política RLS releem a matriz. Não há cache além da requisição.

## 3. Caminho comum de gravação dos cadastros

Todas as telas de cadastro seguem o mesmo desenho; a lista de campos e mensagens de cada uma está no spec da tela.

```
Tela (cliente) monta os dados → server action (acoes*.ts)
  1. valida com as regras puras (*Regras.ts, lib/validation.ts): formato, obrigatórios, dígitos verificadores
  2. normaliza: nomes em caixa alta, e-mail minúsculo, documentos só dígitos
  3. checagens que precisam do banco (CPF, celular, e-mail repetidos) com o cliente de servidor sob RLS
  4. rpc da função transacional do banco (salvar_usuario, salvar_empresa, salvar_fornecedor, salvar_patrocinador,
     salvar_item, salvar_permissoes), que revalida permissão, aplica as regras de negócio, grava tudo de uma vez
     e chama registrar_log
  5. revalidatePath da lista (e da lista irmã quando a empresa tem mais de um papel)
  6. retorna { ok, mensagem } ou { ok: false, erro } com texto em português; erros do banco são traduzidos por erroBanco
```

Particularidades:

- **Usuário novo** (2.1): antes do passo 4, `inviteUserByEmail` com o cliente admin cria a conta no Auth; se o e-mail não sair, `createUser` sem confirmar e o convite é reenviado depois pela ficha. Se `salvar_usuario` falhar numa conta nova, `deleteUser` desfaz.
- **Empresa** (2.2, 2.3, 2.4): ao digitar o documento completo em cadastro novo, `buscarEmpresa(papel, doc)` → `empresa_por_documento`. "mesmo" avisa que já existe no papel; "outro" preenche a ficha com os dados existentes e a gravação acrescenta o papel.
- **Fornecedor** (2.3): `salvar_fornecedor` grava a ficha via `salvar_empresa` e troca os `fornecedor_item` na mesma transação, mantendo só itens das categorias marcadas; o log `fornecedor.itens` registra quantos entraram e saíram. "Item que não está no catálogo" chama `salvar_item` antes e marca o item criado.
- **Catálogo** (2.6 a 2.8): a mesma `CatalogoTela` para os três tipos; a permissão conferida é a do tipo (`funcionalidade_item`). Lista via `catalogo_itens(tipo)` com a contagem de fornecedores que oferecem cada item.

## 4. Operação

### 4.1 Criar o primeiro Admin

Painel do Supabase: convidar o e-mail em Authentication e inserir `usuario_perfil (usuario_id, 'admin')` no SQL Editor. Ou `npm run criar-admin -- email "Nome"` em `apps/web` com `.env.local` preenchido. A pessoa cria a senha por 1.3. Em homologação o Admin é o e-mail do Gilmar.

### 4.2 Deploy e banco em homologação (stack atual)

```
Branch de trabalho → pull request em homolog
  → CI: web (lint, typecheck, build), mobile (analyze, test), banco (auth_stub.sql + migrações em Postgres 17 vazio)
  → Vercel publica uma prévia do PR
Merge em homolog
  → Vercel publica orizon-git-homolog-zumar1.vercel.app
  → job publicar-banco-homolog é ignorado (segredos do GitHub não cadastrados):
    a migração é aplicada à mão no SQL Editor e a versão registrada em supabase_migrations.schema_migrations
Push em main → Vercel publica produção (só na Fase 1)
```

Migração nova: arquivo em `supabase/migrations/` com prefixo maior que o último; nunca editar migração mesclada; toda tabela nova precisa de `grant` para `authenticated`. Templates de e-mail só entram quando o SMTP for ligado.

### 4.3 Deploy no alvo (depois da migração)

```
Branch migracao/* → pull request em homolog
  → CI único web: npm ci, tsc --noEmit, lint, test, npm audit (alto/crítico), build; mobile: analyze, test
Merge em homolog → git push é só versionamento
Publicar: build da imagem Docker (deps, builder, runner) e subida no host da Laks, segredos de servidor só em runtime
Regras e índices do Firestore: firebase deploy --only firestore:rules -P <alvo>, sempre com alvo explícito;
  antes de índices, comparar com o projeto porque o deploy apaga o que não está no arquivo
```

Checklist de corte do Supabase para o Firebase em [migracao/06-checklist-corte.md](migracao/06-checklist-corte.md).

## 5. E-mails

| Momento | Template (em `supabase/templates/`) | Hoje | No alvo |
|---|---|---|---|
| Convite (2.1 e criar-admin) | `convite.html` | e-mail padrão do Supabase, só link | `lib/mailgrid.ts`, link + código |
| Esqueci minha senha | `redefinir-senha.html` | só link | código |
| Código de acesso (celular) | `codigo-acesso.html` | não usado | código |
| Confirmar e-mail | `confirmar-email.html` | não usado | conforme o app |

Remetente previsto `nao-responda@orizonsportss.com.br`, nome "Orizon Pass", domínio a verificar no Mailgrid (SPF e DKIM).

## 6. Fluxos previstos sem código

Login do celular com digital e autocadastro de Visitante, inscrição em evento, importação da planilha de atletas, credenciamento pelo Staff, convite ao contato do patrocinador e equipe por evento, contratos, orçamento com cotação dos itens do catálogo, contas a pagar e a receber, prestação de contas, ASAAS, WhatsApp. Hipóteses em [prd.md](prd.md).
