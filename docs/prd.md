# PRD · Orizon Pass

> Regras de produto no nível de módulo e os invariantes do sistema, em 28/11/2026 (branch `homolog`, commit `b68a624`). A regra tela a tela (campos, mensagens, decisões do Gilmar datadas) vive em [specs/](specs/README.md) e é atualizada no mesmo PR que muda a tela; este documento não repete esse detalhe, aponta para ele. Marcas: **[código]** verificado no repositório; **[hipótese]** interpretação a validar com o Gilmar. Na migração para Firebase, o que hoje é trigger ou RLS vira código servidor (ver [migracao/05-mapeamento-firestore.md](migracao/05-mapeamento-firestore.md)).

## Regras gerais (valem para tudo)

Fonte: [specs/00-regras-gerais.md](specs/00-regras-gerais.md).

- **[código]** Todos os usuários são da Orizon. Cliente, fornecedor e patrocinador são cadastros ligados aos eventos, sem login.
- **[código]** Uma pessoa, um CPF, um perfil. Ser Atleta é ter inscrição em um evento.
- **[código]** Nomes próprios em CAIXA ALTA, e-mails em minúsculo, documentos e telefones só dígitos. Vale no banco (trigger), não só na tela.
- **[código]** Nada é excluído fisicamente: inativa-se ou marca-se `excluido_em`.
- **[código]** Toda gravação registra em `log_auditoria` (somente inserção, só Admin lê).
- **[código]** Cada tela confere a permissão do perfil (ver, criar, editar, aprovar) e o banco confere de novo (RLS). Plataforma é só do Admin.
- **[código]** Erro do banco nunca vira tela vazia nem "usuário sem perfil": a falha é mostrada.
- **[código]** Toda funcionalidade nova tem prévia aprovada pelo Gilmar antes de ser feita. Durante o congelamento (28/11), nenhuma funcionalidade nova entra.

## Módulo de Autenticação

Fonte: [specs/01-login-web.md](specs/01-login-web.md).

- **[código]** Login por e-mail e senha; senha forte (8 caracteres, minúscula, maiúscula, número, símbolo).
- **[código]** Recuperação e convite por código de 6 dígitos (24 h, reenvio após 60 s) ou link. **Hoje chega só o link**: o SMTP do Mailgrid não está ligado e o Supabase manda o e-mail padrão.
- **[código]** "Esqueci minha senha" não revela se o e-mail existe.
- **[código]** Toda conta nova nasce Visitante (trigger `ao_criar_conta`); perfis internos são dados na tela 2.1.
- **[código]** Primeiro acesso web **pausado** em 27/11: `/primeiro-acesso` redireciona para `/entrar`. O fluxo (e-mail, código, senha, dados, aceite de termos) fica guardado para o celular.
- **[código]** Rotas `/inicio` e `/m/...` exigem sessão.
- **[código]** Páginas `/termos` e `/privacidade` publicadas na versão 1.0 em 28/11/2026 (texto da Laks, revisão de Adriano pendente; dados da empresa entre colchetes).
- **Decisão para a migração [decidida por Adriano em 28/11/2026: código]:** o Firebase Auth não envia código de 6 dígitos nativamente, só link. Como a tela aprovada usa código e hoje nem o Supabase está mandando código, a Laks vai implementar o código no servidor: gera, guarda o HMAC com validade de 24 h em `codigosAcesso/{email}`, envia por Nodemailer e, ao validar, emite a sessão ou o link de redefinição. Mantém a experiência aprovada e elimina a dependência do provedor.

## Módulo Plataforma (exclusivo do Admin)

Fonte: [specs/03-plataforma-perfis-subtipos-permissoes.md](specs/03-plataforma-perfis-subtipos-permissoes.md).

- **[código]** Dez perfis do sistema protegidos (não mudam de código, não são excluídos; Admin não é inativado). Perfis livres criados pelo Admin funcionam só pela matriz.
- **[código]** Participação: permanente, eventual, não se aplica. Sub-tipo pertence a um perfil e, em uso, não muda de perfil.
- **[código]** Matriz perfil x funcionalidade x ação salva de uma vez (tudo ou nada). Admin não tem matriz. Plataforma fica fora.
- **[código]** Não se inativa ou exclui perfil com usuários; não se exclui perfil com sub-tipos ou usado em evento.
- 1.1 ASAAS, 1.2 E-mail e 1.6 WhatsApp: previstos, sem código.

## Módulo Cadastros

| Tela | Spec | Situação |
|---|---|---|
| 2.1 Usuários | [specs/04](specs/04-cadastros-usuarios.md) | no ar |
| 2.2 Clientes | [specs/05](specs/05-cadastros-clientes.md) | no ar |
| 2.3 Fornecedores | [specs/06](specs/06-cadastros-fornecedores.md) | no ar, com itens oferecidos |
| 2.4 Patrocinadores | [specs/08](specs/08-cadastros-patrocinadores.md) | no ar |
| 2.5 Grupo/Assessoria | | sem tela; **[hipótese]** usa `empresa` com papel `grupo` |
| 2.6 Serviços, 2.7 Mercadorias, 2.8 Equipamentos | [specs/07](specs/07-cadastros-catalogo.md) | no ar |
| 2.9 Locais/Arenas | | sem tela |

Regras de módulo que atravessam as telas:

- **[código]** **Cadastro único de empresas**: um registro por CNPJ/CPF, com vários papéis (`tipos`), situação por papel (`tipos_inativos`), gravação sempre por `salvar_empresa`, que só grava os campos enviados. Ao digitar um documento já cadastrado em outro papel, a ficha aproveita os dados.
- **[código]** Leitura por papel e permissão: Clientes por `cadastros.clientes`, Fornecedores por `cadastros.fornecedores`, Patrocinadores por `cadastros.patrocinadores`; Grupo ainda usa a permissão de Clientes.
- **[código]** **Usuários**: Atleta e Visitante nunca são criados pela web; só o Admin dá ou tira Admin; ninguém se auto-rebaixa nem se auto-inativa; usuário novo entra por convite para criar a própria senha.
- **[código]** **Catálogo** único de serviços, mercadorias e equipamentos, sem preço (preço, quantidade e prazo ficam no orçamento do evento). O fornecedor marca os itens que oferece, só dentro das categorias que marcou. Equipamento pode ser próprio (patrimônio) e/ou alugado.
- **[código]** **Patrocinador** participa como patrocinador (cota e marca) e/ou expositor (estande); Expositores saiu do menu. Sem logo. Convite ao contato e equipe por evento ficam para quando houver e-mail e módulo Eventos.

## Módulo Eventos (Fase 2)

- **[código]** Tabela mínima de evento e papel no evento (origem manual, importação ou inscrição). Importação da planilha de atletas tem tabela de histórico. Sem tela.
- **[hipótese]** A importação cria só Atletas e dá o papel no evento. Credenciamento é feito pelo Staff no app. Cota e contrapartidas do patrocinador, reserva de equipamento próprio e preço por fornecedor ficam no evento e no orçamento.
- Previstos: 3.1 Criação, 3.2 Contratos, 3.3 Inscrições, 3.4 Mapa da Arena, 3.5 Resultados, 3.6 Calendário, 3.7 Kit, 3.8 Credenciamento/Check-in. Pendente onde ficam Categorias/Modalidades (proposta do Gilmar: dentro de 3.1).

## Módulo Financeiro (Fase 2 ou posterior)

- Previstos: 4.1 Orçamento, 4.2 Contas à Pagar, 4.3 Contas à Receber, 4.4 Prestação de Contas. Nada implementado.
- **[hipótese]** Contas a Pagar paga fornecedores com os dados bancários e PIX do cadastro 2.3; o orçamento cota os itens do catálogo por fornecedor e guarda histórico de preços.

## Integrações Externas

- **[código]** ViaCEP (`viacep.com.br`), chamado do navegador para preencher endereço.
- **[código]** E-mail de login via Supabase Auth (padrão, sem SMTP próprio). No alvo, Nodemailer + Mailgrid.
- Previstas no menu, sem código: ASAAS, WhatsApp, E-mail (configuração).

## Restrições e Invariantes

Cada item diz como é garantido hoje e como fica no alvo.

1. **[código]** Um perfil por pessoa. Hoje: índice único em `usuario_perfil.usuario_id`. Alvo: campo `perfil` em `usuarios/{uid}`.
2. **[código]** CPF, celular e e-mail únicos. Hoje: índice, trigger e checagem na action. Alvo: documentos em `unicos/` criados com `.create()` na mesma transação; sem isso a unicidade deixa de existir.
3. **[código]** Documento de empresa único entre não excluídos. Hoje: índice parcial. Alvo: id do documento = CNPJ/CPF.
4. **[código]** Nome de item único por tipo entre não excluídos. Hoje: índice parcial. Alvo: `unicos/item_{tipo}_{nome}`.
5. **[código]** Admin não é inativado, excluído nem perde o código; ninguém se auto-rebaixa de Admin nem se auto-inativa.
6. **[código]** Log de auditoria é somente inserção; só Admin lê. Alvo: gravação só pelo Admin SDK, regra do Firestore nega cliente.
7. **[código]** `ativo`, `excluido_em` e `email` do usuário só mudam por quem tem `cadastros.usuarios:editar`.
8. **[código]** Atleta e Visitante nunca são criados pela web.
9. **[código]** Plataforma é só do Admin e fica fora da matriz.
10. **[código]** Toda gravação composta (usuário + perfil + ficha; empresa + papel + itens; matriz inteira) acontece numa única função do banco. Alvo: uma transação do Admin SDK por operação. Não dividir em várias escritas.
11. **[código]** Itens oferecidos de um fornecedor só dentro das categorias marcadas; desmarcar categoria retira os itens dela.
12. **[código]** Campos de patrimônio do equipamento são zerados quando o item não é próprio; `proprio` e `alugado` são falsos fora do tipo equipamento.
13. **[hipótese]** Nenhum dado de produção existe: a migração recria o banco de homologação do zero, sem script de carga, só com os dados de referência (perfis, sub-tipos, funcionalidades, permissões iniciais, termos 1.0).
