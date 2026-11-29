# Workflows · Orizon Pass

> Fluxos transversais do sistema na stack nova (branch `migracao/stack`, 28/11/2026): autenticação, montagem do painel e permissões, o caminho comum de gravação dos cadastros, operação e deploy. O passo a passo de cada tela (campos, botões, mensagens) está em [specs/](specs/README.md). "Grava em X" significa a coleção X do Firestore; o modelo está em [spec.md](spec.md) e [migracao/05-mapeamento-firestore.md](migracao/05-mapeamento-firestore.md).

## 1. Autenticação

### 1.1 Login (`/entrar`)

```
Abre /entrar (com sessão válida, a página manda para /inicio)
  → LoginForm valida e-mail (regex) e senha não vazia
  → signInWithEmailAndPassword no SDK web do Firebase (sem guardar nada no navegador)
      • erro → mensagem traduzida (authErrorMessage: senha errada, muitas tentativas, inativo)
  → POST /api/sessao com o ID token e "Manter conectado"
      • confere o token (login de até 5 minutos), recusa usuário sem cadastro, inativo ou excluído
      • cria o cookie httpOnly __session: 14 dias, ou de navegador se "Manter conectado" estiver desmarcado
      • grava usuarios/{uid}.ultimoAcessoEm
  → /inicio carrega o painel e redireciona para a primeira funcionalidade liberada
      • nenhum módulo liberado → "Nenhum módulo liberado"
```

O `proxy.ts` (antigo middleware) só confere se o cookie existe (rota protegida sem cookie vai para `/entrar`). A validação de verdade (assinatura, revogação, usuário ativo) é feita no layout do painel, no servidor.

### 1.2 Esqueci minha senha (`/esqueci-senha`, 3 etapas)

```
e-mail → POST /api/codigo
   • sem cadastro ativo: não envia nada, mas responde igual (não revela cadastro)
   • com cadastro: gera código de 6 dígitos (HMAC em codigosAcesso/{e-mail}, 24 h) e envia pelo Mailgrid
   • pedido de novo antes de 60 s: "Aguarde N segundos para pedir outro código."
código → POST /api/codigo/conferir (confere sem gastar; 5 erros apagam o código)
nova senha + repetição → POST /api/senha
   • confere o código de novo, recusa senha fraca e senha igual à atual
   • grava a senha no Auth, confirma o e-mail, apaga o código, registra no log
   • a tela abre a sessão sozinha (abrirSessao) → "Senha redefinida" → Continuar → /inicio
```

### 1.3 Criar senha por convite (`/criar-senha`)

```
botão do e-mail: /criar-senha?email=…&codigo=… → confere sozinho → etapa senha
sem o botão: a pessoa digita o e-mail e o código → /api/codigo/conferir
nova senha + repetição → /api/senha (mesmo caminho de 1.2) → "Senha criada" → /inicio
```

Código vencido ou usado: o novo convite sai pela ficha do usuário (2.1, botão "Reenviar convite").

### 1.4 Primeiro acesso de Visitante

**Pausado na web** desde 27/11: `/primeiro-acesso` redireciona para `/entrar`. O componente antigo saiu na migração (fica no histórico do git); o autocadastro será no app, pelo servidor.

### 1.5 Sair

Rodapé da Sidebar → server action `sair` → revoga os tokens da pessoa no Auth (encerra a sessão em todos os navegadores) → apaga o cookie → `/entrar`.

## 2. Painel e permissões

### 2.1 Montagem do menu (toda requisição autenticada)

```
layout (painel) → carregarPainel (cache por requisição)
  → usuarioAtual: verifySessionCookie(__session, checar revogação)
  → carregarAtor: usuarios/{uid} (sem cadastro, inativo ou excluído → sem painel) e perfis/{perfil}
      • as permissões do perfil ficam no ator; perfil inativo não libera nada
  → montarMenu: funcionalidades de lib/funcionalidades.ts
      • admin: tudo; outros: ação "ver" na matriz do perfil
      • Plataforma só para o Admin, mesmo que a matriz libere algo
      • numeração 1.1, 1.2… 2.1… pela ordem dentro do módulo; módulo sem item liberado não aparece
```

### 2.2 Abrir uma funcionalidade (`/m/[codigo]`)

Localiza o item no menu do usuário (não liberado → 404). Telas construídas: perfis, sub-tipos, permissões, usuários, clientes, fornecedores, patrocinadores, serviços, mercadorias, equipamentos. A página consulta `pode(ator, codigo, "criar")` e `pode(ator, codigo, "editar")` e a tela mostra ou esconde botões. Funcionalidade sem tela mostra o espaço reservado.

### 2.3 Como uma permissão vale

O Admin salva a matriz em 1.5 (`salvarPermissoes`, tudo ou nada, com log). No próximo request de quem tem o perfil, o ator é recarregado com a matriz nova. Não há cache além da requisição.

## 3. Caminho comum de gravação dos cadastros

Todas as telas de cadastro seguem o mesmo desenho; a lista de campos e mensagens de cada uma está no spec da tela.

```
Tela (cliente) monta os dados → server action (acoes*.ts) → executar() de lib/acao.ts
  1. pega o banco e o usuário logado (sem sessão → "Sua sessão terminou. Entre de novo.")
  2. função da regra em src/lib (usuarios, empresas, itens, perfis):
     a. confere a permissão (pode / exigirAdmin)
     b. valida a entrada com o schema Zod (formato e as regras do spec; campos a mais descartados)
     c. padroniza: nomes em caixa alta, e-mail minúsculo, documentos só dígitos
     d. transação no Firestore: lê o que precisa (inclusive unicos/), recusa repetição, grava tudo,
        troca as chaves de unicos e grava o log de auditoria
  3. revalidatePath da lista (e das listas irmãs quando a empresa tem mais de um papel)
  4. retorna { ok, mensagem } ou { ok: false, erro } com texto em português; erro inesperado vai para o log do servidor
```

Particularidades:

- **Usuário novo** (2.1): a conta do Auth é criada antes da transação (uid UUID); se a gravação falhar, a conta é apagada. Depois sai o convite com código; se o e-mail não sair, o cadastro fica e o convite é reenviado pela ficha. Inativar a pessoa desliga a conta no Auth e encerra as sessões.
- **Empresa** (2.2, 2.3, 2.4): ao digitar o documento completo em cadastro novo, `buscarEmpresa(papel, doc)` lê `unicos/documento_*`. "mesmo" avisa que já existe no papel; "outro" preenche a ficha com os dados existentes e a gravação soma o papel à mesma empresa.
- **Fornecedor** (2.3): a mesma transação grava a ficha, os `itensOferecidos` (só itens das categorias marcadas) e o `fornecedoresQtd` de cada item que entrou ou saiu; o log `fornecedor.itens` registra quantos entraram e saíram. "Item que não está no catálogo" chama `salvarItem` antes e marca o item criado.
- **Catálogo** (2.6 a 2.8): a mesma `CatalogoTela` para os três tipos; a permissão conferida é a do tipo. A lista usa o `fornecedoresQtd` desnormalizado.

## 4. Operação

### 4.1 Criar o primeiro Admin

`npm run criar-admin -- -P homolog email@exemplo.com "Nome"` em `apps/web`, com o `service-account.json` e o Mailgrid configurados. A pessoa recebe o convite e cria a senha por 1.3. O script recusa se a credencial for de outro projeto.

### 4.2 Dados de referência e regras do banco

```
npm run semear -- -P homolog            perfis do sistema, sub-tipos e termos 1.0 (idempotente)
firebase deploy --only firestore -P homolog --config ../../firebase.json
                                        firestore.rules e firestore.indexes.json, sempre com alvo explícito
npm run test:regras                     regras testadas no emulador antes de publicar
```

### 4.3 Deploy

```
Branch → pull request em homolog
  → CI: web (tsc, lint, testes, auditoria de produção, build), mobile (analyze, test)
Merge em homolog → git push é só versionamento, nada é publicado
Publicar: docker build -f apps/web/Dockerfile (contexto na raiz, NEXT_PUBLIC_* como build-arg)
  → imagem sobe no host da Laks (o mesmo do Vinco) com os segredos de servidor só na execução
Regras e índices do Firestore: firebase deploy --only firestore -P <alvo>, passo manual
```

Checklist de corte em [migracao/06-checklist-corte.md](migracao/06-checklist-corte.md).

### 4.4 Desenvolvimento local sem conta

Emuladores do Firebase (Auth e Firestore, projeto `demo-orizon`) e `next dev` com as variáveis de emulador: nenhum e-mail real sai, as mensagens aparecem no terminal. Passo a passo na seção 7 de [homologacao.md](homologacao.md).

## 5. E-mails

| Momento | Modelo (`src/lib/emails.ts`) | Conteúdo |
|---|---|---|
| Convite (2.1 e criar-admin) | `emailConvite` | código de 6 dígitos e botão para `/criar-senha` com e-mail e código |
| Esqueci minha senha | `emailRedefinir` | código de 6 dígitos |
| Código de acesso (celular, futuro) | `emailCodigoAcesso` | código de 6 dígitos |

Saem pelo Mailgrid da Laks (`cloud25.mailgrid.net.br`, remetente `orizon@laks.net.br`, nome "Orizon Pass"). Cada envio fica em `emailsEnviados/{id da fila}`; o webhook `/api/webhooks/mailgrid` marca entregue, bounce ou soft bounce (só eventos do nosso remetente, com token) e a ficha do usuário avisa quando o convite não foi entregue.

## 6. Fluxos previstos sem código

Login do celular com digital e autocadastro de Visitante, inscrição em evento, importação da planilha de atletas, credenciamento pelo Staff, convite ao contato do patrocinador e equipe por evento, contratos, orçamento com cotação dos itens do catálogo, contas a pagar e a receber, prestação de contas, ASAAS, WhatsApp. Hipóteses em [prd.md](prd.md).
