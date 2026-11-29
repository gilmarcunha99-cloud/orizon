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
- **[código]** Recuperação e convite por código de 6 dígitos gerado no servidor (24 h, 5 tentativas, reenvio após 60 s, um código ativo por e-mail); o convite traz também um botão que abre `/criar-senha` com e-mail e código. E-mail pelo Mailgrid da Laks (migração de 28/11/2026).
- **[código]** "Esqueci minha senha" não revela se o e-mail existe.
- **[código]** Conta do painel nasce com o perfil escolhido na tela 2.1 (o antigo gatilho que criava Visitante saiu com o Supabase). Autocadastro de Visitante será no app, pelo servidor.
- **[código]** Usuário inativo ou excluído não entra; inativar desliga a conta no Auth e encerra as sessões.
- **[código]** Primeiro acesso web **pausado** em 27/11: `/primeiro-acesso` redireciona para `/entrar`. O fluxo (e-mail, código, senha, dados, aceite de termos) fica guardado para o celular.
- **[código]** Rotas `/inicio` e `/m/...` exigem sessão.
- **[código]** Páginas `/termos` e `/privacidade` publicadas na versão 1.0 em 28/11/2026 (texto da Laks, revisão de Adriano pendente; dados da empresa entre colchetes).
- **Decisão de Adriano em 28/11/2026: código, não link.** O Firebase Auth só manda link; o código é gerado no servidor, guardado como HMAC em `codigosAcesso/{e-mail}` e enviado por Nodemailer. Implementado na fase 1 da migração.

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
- **[código]** E-mail de acesso por Nodemailer + Mailgrid da Laks (`orizon@laks.net.br`), com webhook de entrega filtrado pelo remetente.
- **[código]** Firebase (Firestore e Authentication).
- Previstas no menu, sem código: ASAAS, WhatsApp, E-mail (configuração).

## Restrições e Invariantes

Como cada uma é garantida no código depois da migração (28/11/2026). Os testes citados ficam em `apps/web/scripts/`.

1. **[código]** Um perfil por pessoa: campo `perfil` em `usuarios/{uid}` (`testar-usuarios.mjs`).
2. **[código]** CPF, celular e e-mail únicos: documentos em `unicos/` criados com `tx.create()` na mesma transação; o CPF nunca é liberado (`testar-usuarios.mjs`).
3. **[código]** Um cadastro de empresa por CNPJ/CPF: `unicos/documento_*`; o mesmo documento em outro papel soma o papel (`testar-empresas.mjs`).
4. **[código]** Nome de item único por tipo: `unicos/item_<tipo>_*` (`testar-itens.mjs`).
5. **[código]** Admin não é inativado nem excluído e não muda de código; ninguém se auto-rebaixa de Admin nem se auto-inativa (`testar-perfis.mjs`, `testar-usuarios.mjs`).
6. **[código]** Log de auditoria gravado só pelo servidor, na mesma transação; as regras do Firestore negam o cliente (`testar-regras-firestore.mjs`).
7. **[código]** `ativo`, `excluidoEm`, `email`, `perfil`, `cpf` e `subtipoId` só mudam pelo servidor, com `cadastros.usuarios:editar`; o app não altera esses campos (`firestore.rules`).
8. **[código]** Atleta e Visitante nunca são criados pela web (`testar-usuarios.mjs`, `testar-entradas.mjs`).
9. **[código]** Plataforma é só do Admin e fica fora da matriz (`testar-acesso.mjs`, `testar-perfis.mjs`).
10. **[código]** Toda gravação composta (usuário + unicidades + log; empresa + papel + itens + contagem nos itens; matriz inteira) é uma única transação do Admin SDK. Não dividir em várias escritas.
11. **[código]** Itens oferecidos de um fornecedor só dentro das categorias marcadas; desmarcar categoria retira os itens dela, e a contagem `fornecedoresQtd` do item acompanha (`testar-empresas.mjs`).
12. **[código]** Campos de patrimônio do equipamento são zerados quando o item não é próprio; `proprio` e `alugado` são falsos fora do tipo equipamento (`testar-itens.mjs`).
13. **[hipótese]** Nenhum dado de produção existe: a migração recria o banco de homologação do zero, sem script de carga, só com os dados de referência (perfis, sub-tipos, funcionalidades, permissões iniciais, termos 1.0).
