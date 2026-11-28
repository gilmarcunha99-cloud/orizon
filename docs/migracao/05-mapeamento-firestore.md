# Mapeamento Postgres para Firestore

Referência da fase 1. Parte das 16 tabelas e 24 funções em `supabase/migrations/` até `20261128090000_patrocinadores.sql`. Princípios:

- Firestore não tem join, não tem índice único e limita a transação a 500 documentos. Onde o Postgres garantia unicidade por índice, o id do documento vira a chave ou um documento em `unicos/` é criado com `.create()` na mesma transação (falha se já existir).
- "Um por pessoa" vira campo embutido no documento da pessoa.
- Dado de referência mantido por migração (funcionalidades) vira constante em código, versionada e testável.
- O site só escreve pelo Admin SDK no servidor. O cliente web não grava nada direto. O app Flutter grava o mínimo (próprio cadastro e consentimento) sob regras.
- Nomes de coleção e campo em camelCase, português sem acento, como as funções TypeScript. `criadoEm`, `atualizadoEm`, `excluidoEm` como `Timestamp`.
- Toda função que grava começa com `pode()` e termina com `registrarLog()`, dentro da mesma transação quando possível (o log pode ficar fora da transação se o limite de 500 apertar; registrar isso na função).

## Coleções

### `usuarios/{uid}`

Substitui `usuario` + `usuario_perfil` + `ficha_atleta`. `uid` é o do Firebase Auth.

| Campo | Tipo | Origem |
|---|---|---|
| `nome`, `email`, `cpf`, `celular`, `dataNascimento` (string `aaaa-mm-dd`), `genero`, `ativo` | | `usuario` |
| `perfil` (código), `subtipoId` | string, string ou null | `usuario_perfil` (um por pessoa) |
| `fichaAtleta` | mapa com `cidade`, `uf`, `camiseta`, `grupo`, `emergenciaNome`, `emergenciaCelular`, `tipoSanguineo`, `saudeObs`, `responsavelNome`, `responsavelCpf`, `responsavelCelular` ou null | `ficha_atleta` |
| `criadoEm`, `atualizadoEm`, `excluidoEm` | Timestamp | |

Índices: `perfil` (filtro da lista), `excluidoEm` (lista só não excluídos), composto `excluidoEm asc, nome asc`.
Regras (app): `read` e `update` do próprio documento; `update` não pode mudar `ativo`, `excluidoEm`, `email`, `perfil`, `subtipoId` (checar com `request.resource.data.diff(resource.data).affectedKeys()`). `create` e `delete` negados (o servidor cria).

### `unicos/{chave}`

Garante unicidade. Documento `{ colecao, id, criadoEm }`. Chaves: `cpf_<11 dígitos>`, `celular_<11 dígitos>`, `email_<minúsculo>`, `item_<tipo>_<nome normalizado>`, `subtipo_<perfil>_<nome normalizado>`, `perfil_nome_<nome normalizado>`. Criado com `tx.create()`; ao trocar o valor, apagar o antigo e criar o novo na mesma transação; ao excluir logicamente, manter (igual ao índice parcial atual, que só libera o valor quando `excluido_em` é preenchido: decidir por campo, hoje CPF nunca libera e documento de empresa libera).
Regras: tudo negado ao cliente.

### `perfis/{codigo}`

Substitui `perfil` + `permissao`.

| Campo | Tipo |
|---|---|
| `nome`, `descricao`, `participacao` (`permanente`, `eventual`, `nao_se_aplica`), `sistema`, `ativo`, `ordem` | |
| `permissoes` | mapa `codigoFuncionalidade` para lista de ações (`ver`, `criar`, `editar`, `aprovar`); nunca contém funcionalidades do módulo Plataforma; ausente ou vazio para `admin` |
| `criadoEm`, `atualizadoEm` | |

Os 10 perfis do sistema e as permissões iniciais entram pelo `scripts/semear.mjs` (reproduzindo as cargas de `20261126000000` e `20261127010000`). Unicidade do nome em `unicos/perfil_nome_*`.
Regras (app): `read` para autenticado; escrita negada.

### `subtipos/{id}`

`perfil`, `nome`, `ativo`, `criadoEm`. Unicidade em `unicos/subtipo_<perfil>_<nome>`. Índice: `perfil`. Regras (app): `read` autenticado.

### Funcionalidades: constante em código

`lib/funcionalidades.ts` exporta a lista das 27 funcionalidades (`codigo`, `modulo`, `nome`, `ordem`) na ordem de `specs/02-tela-principal.md`, com o `MODULOS` que hoje está em `lib/painel.ts`. Mudar a lista é um PR com teste (`testar-funcionalidades.mjs`). Nenhuma coleção.

### `empresas/{documento}`

Substitui `empresa` + `fornecedor_item`. Id = CNPJ (14 dígitos) ou CPF (11 dígitos), só números: garante o cadastro único. Exclusão lógica mantém o id ocupado.

| Campo | Tipo | Origem |
|---|---|---|
| `tipos[]` (`cliente`, `fornecedor`, `patrocinador`, `grupo`), `tiposInativos[]`, `tipoPessoa` (`pj`, `pf`) | | `empresa` |
| `razaoSocial`, `nome`, `inscricaoEstadual`, `contatoNome`, `contatoCargo`, `email`, `celular`, `telefone`, `emailFinanceiro`, `site`, `cep`, `logradouro`, `numero`, `complemento`, `bairro`, `cidade`, `uf`, `observacoes` | | |
| fornecedor: `categorias[]`, `descricaoServicos`, `meiosPagamento[]`, `pixTipo`, `pixChave`, `banco`, `agencia`, `conta`, `contaTipo`, `titularNome`, `itensOferecidos[]` (ids de `itens`) | | `empresa`, `fornecedor_item` |
| patrocinador: `participacao[]` (`patrocinador`, `expositor`), `ramo`, `descricaoComercial` | | |
| `criadoEm`, `atualizadoEm`, `excluidoEm` | | |

`expositor` deixa de existir como tipo (a migração de 28/11 já converteu). Índices: `tipos array-contains` combinado com `excluidoEm` (um composto por papel, Firestore exige), `itensOferecidos array-contains` (contagem de fornecedores por item). Regras: tudo negado ao cliente.

### `itens/{id}`

Substitui `item`. `tipo` (`servico`, `mercadoria`, `equipamento`), `nome`, `categoria`, `unidade`, `descricao`, `ativo`, `proprio`, `alugado`, `qtdPropria`, `estado`, `patrimonio`, `localGuarda`, `criadoEm`, `atualizadoEm`, `excluidoEm`. Unicidade em `unicos/item_<tipo>_<nome>`. Índice composto `tipo asc, excluidoEm asc, nome asc`. Contagem de fornecedores por item: consulta `empresas where itensOferecidos array-contains id and tipos array-contains 'fornecedor'`; como o Firestore só aceita um `array-contains` por consulta, filtrar o papel em memória (o conjunto é pequeno) ou manter `fornecedoresQtd` desnormalizado e atualizado na transação de `salvarFornecedor` (preferido). Regras: tudo negado ao cliente.

### `eventos/{id}`

`nome`, `clienteId` (documento da empresa), `dataInicio`, `dataFim`, `local`, `status`, `criadoEm`, `atualizadoEm`, `excluidoEm`. Subcoleções:

- `papeis/{usuarioId_perfil}`: `usuarioId`, `perfil`, `subtipoId`, `origem`, `criadoEm`. Id composto garante o único por (evento, usuário, perfil). Consulta "inscrições da pessoa" é um grupo de coleção `papeis where usuarioId == uid and perfil == 'atleta'`: índice de grupo de coleção obrigatório.
- `importacoes/{id}`: `arquivoNome`, `status`, `totalLinhas`, `linhasOk`, `linhasErro`, `erros[]`, `criadoPor`, `criadoEm`.

Índice: `clienteId asc, excluidoEm asc, dataInicio desc` (eventos do cliente). Regras (app): `read` do evento para quem tem papel nele (consulta a subcoleção na regra é cara; na fase 1 o app não lê eventos, deixar negado).

### `termosVersao/{id}` e `usuarios/{uid}/consentimentos/{termoVersaoId}`

`termosVersao`: `tipo`, `versao`, `url`, `publicadoEm`; semeado com 1.0 de cada. Regras: `read` para todos (inclusive anônimo, como hoje).
`consentimentos`: `aceitoEm`, `origem` (`web`, `app`). Id = versão aceita garante um por (usuário, termo). Regras (app): `create` só do próprio uid; sem `update` ou `delete`.

### `logAuditoria/{id}`

`usuarioId`, `acao`, `entidade`, `entidadeId`, `dados`, `criadoEm`. Gravado só pelo Admin SDK (`registrarLog`). Regras: tudo negado ao cliente; a leitura do Admin é pelo servidor. Índice `criadoEm desc` para a tela futura.

### `codigosAcesso/{email}`

Novo (não existe no Postgres): `hmac`, `tipo` (`recuperar`, `convite`, `acesso`), `expiraEm`, `tentativas`, `enviadoEm`. Regras: tudo negado ao cliente.

## Funções: do SQL para o TypeScript

| Função SQL | Função TypeScript | Arquivo alvo | Observação |
|---|---|---|---|
| `tem_perfil(p)`, `eh_admin()` | `ehAdmin(usuario)` | `lib/acesso.ts` | recebe o documento já carregado |
| `pode(f, a)` | `pode(usuario, funcionalidade, acao)` | `lib/acesso.ts` | admin sempre verdadeiro; lê `perfis/{perfil}.permissoes` com cache por requisição |
| `funcionalidade_item(tipo)` | `funcionalidadeDoItem(tipo)` | `lib/itens.ts` | mapa fixo |
| `registrar_log(...)` | `registrarLog(tx, uid, acao, entidade, id, dados)` | `lib/auditoria.ts` | dentro da transação quando houver |
| `ao_criar_conta` (trigger em `auth.users`) | parte de `criarUsuario` | `lib/usuarios.ts` | não há trigger: o servidor cria o usuário no Auth e o documento na mesma operação; perfil inicial `visitante` só no autocadastro do app (função do Cloud Functions ou do próprio app com regra) |
| `proteger_campos_usuario` | regra do Firestore + checagem em `salvarUsuario` | `firestore.rules`, `lib/usuarios.ts` | |
| `proteger_perfil_sistema` | checagens em `salvarPerfil`, `excluirPerfil` | `lib/perfis.ts` | |
| `padronizar_usuario`, `padronizar_ficha_atleta`, `padronizar_empresa`, `padronizar_item` | `normalizarUsuario`, `normalizarEmpresa`, `normalizarItem` | `*Regras.ts` (puras) | aplicadas antes da gravação; testadas em `testar-regras.mjs` |
| `checar_celular_unico` | `unicos/celular_*` na transação | `lib/unicos.ts` | |
| `salvar_usuario(id, dados, novo)` | `salvarUsuario(ator, dados, novo)` | `lib/usuarios.ts` | transação: `usuarios`, `unicos` (cpf, celular, email), log |
| `salvar_permissoes(perfil, itens)` | `salvarPermissoes(ator, perfil, itens)` | `lib/perfis.ts` | `set` do mapa `permissoes` sem Plataforma; log |
| `salvar_empresa(tipo, id, dados)` | `salvarEmpresa(ator, papel, dados)` | `lib/empresas.ts` | transação em `empresas/{documento}`: cadastro único, só campos enviados, papel e situação; log |
| `salvar_cliente`, `salvar_patrocinador` | `salvarCliente`, `salvarPatrocinador` | `lib/empresas.ts` | validações do papel e chamada a `salvarEmpresa` |
| `salvar_fornecedor(id, dados)` | `salvarFornecedor(ator, dados, itens)` | `lib/empresas.ts` | mesma transação: filtra itens pelas categorias, grava `itensOferecidos`, atualiza `fornecedoresQtd` dos itens que entraram e saíram, log `fornecedor.itens` |
| `salvar_item(id, dados)` | `salvarItem(ator, dados)` | `lib/itens.ts` | transação com `unicos/item_*`; zera patrimônio quando não é próprio |
| `empresa_por_documento(tipo, doc)` | `buscarEmpresaPorDocumento(ator, papel, doc)` | `lib/empresas.ts` | `get` direto por id; exige `pode(papel, criar)` |
| `eventos_do_cliente(cliente)` | `eventosDoCliente(ator, clienteId?)` | `lib/eventos.ts` | exige `pode('cadastros.clientes','ver')` |
| `catalogo_itens(tipo)` | `listarCatalogo(ator, tipo)` | `lib/itens.ts` | usa `fornecedoresQtd` |
| `tocar_atualizado_em` | `atualizadoEm: FieldValue.serverTimestamp()` em toda escrita | | |

Políticas RLS (31) deixam de existir: cada função pública em `lib/*.ts` recebe o ator e confere `pode()` na primeira linha; `testar-acesso.mjs` chama cada uma com um ator sem permissão e espera recusa.

## Dados de referência (`scripts/semear.mjs`)

Idempotente, exige `-P homolog` ou `-P prod`, imprime o `projectId` antes de gravar. Grava: 10 perfis do sistema com as permissões iniciais (diretor e organizador com tudo em Cadastros, Eventos e Financeiro; coordenador conforme a carga de 26/11 e 27/11; staff e terceiros com calendário; staff com credenciamento ver e criar), 6 sub-tipos, 2 termos 1.0. Não cria usuários: o Admin entra por `scripts/criar-admin.mjs` (convite).
