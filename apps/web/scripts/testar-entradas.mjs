// Trava a validação de entrada das server actions com Zod (tarefa 2.3): formato errado recusado com
// mensagem em português, campos a mais descartados, mensagens de regra iguais às dos specs.
//
// Uso (em apps/web): node scripts/testar-entradas.mjs
import assert from "node:assert/strict";
import { FirestoreFalso } from "./apoio/firestore-falso.mjs";

const { validarEntrada, MSG_FORMATO } = await import("../src/lib/entrada.ts");
const { usuarioSchema } = await import("../src/lib/usuarios.ts");
const { clienteSchema, salvarCliente } = await import("../src/lib/empresas.ts");
const { itemSchema } = await import("../src/lib/itens.ts");
const { perfilSchema, permissoesSchema, salvarPermissoes } = await import("../src/lib/perfis.ts");
const { semear } = await import("../src/lib/semente.ts");
const { CLIENTE_VAZIO } = await import("../src/app/(painel)/cadastros/clienteRegras.ts");
const { itemVazio } = await import("../src/app/(painel)/cadastros/catalogoRegras.ts");

let casos = 0;
async function caso(nome, fn) {
  casos++;
  try {
    await fn();
  } catch (e) {
    console.error(`FALHOU: ${nome}\n  ${e.stack}`);
    process.exit(1);
  }
}
const recusa = (schema, dados, msg) => assert.throws(() => validarEntrada(schema, dados), (e) => e.message === msg || (console.error("veio:", e.message), false));

const usuario = {
  nome: "ANA SOUZA",
  email: "ana@x.com",
  cpf: "52998224725",
  celular: "31998124410",
  data_nascimento: "1990-05-20",
  genero: "Feminino",
  ativo: true,
  perfil: "coordenador",
  subtipo_id: "",
  ficha: null,
};

await caso("formato errado vira mensagem em português, nunca erro técnico", () => {
  recusa(usuarioSchema, { ...usuario, nome: 123 }, MSG_FORMATO);
  recusa(usuarioSchema, { ...usuario, ativo: "sim" }, MSG_FORMATO);
  recusa(usuarioSchema, null, MSG_FORMATO);
  recusa(usuarioSchema, { ...usuario, id: "../../outro" }, MSG_FORMATO);
  recusa(itemSchema, { ...itemVazio("servico"), tipo: "arma" }, "Escolha o tipo do item.");
  recusa(perfilSchema, { nome: "X1", descricao: "", participacao: "sempre", ativo: true }, "Escolha Permanente, Eventual ou Não se aplica.");
  recusa(permissoesSchema, { perfil: "staff", itens: "tudo" }, MSG_FORMATO);
});

await caso("mensagens de regra iguais às da tabela do spec 04", () => {
  recusa(usuarioSchema, { ...usuario, nome: "AN" }, "Informe o nome completo.");
  recusa(usuarioSchema, { ...usuario, cpf: "11111111111" }, "CPF inválido.");
  recusa(usuarioSchema, { ...usuario, celular: "3133334444" }, "Celular inválido. Use DDD + 9 dígitos.");
  recusa(usuarioSchema, { ...usuario, perfil: "visitante" }, "O perfil Visitante só entra pelo cadastro no celular.");
  const ok = validarEntrada(usuarioSchema, { ...usuario, id: "" });
  assert.equal(ok.id, undefined, "id vazio = cadastro novo");
});

await caso("campos a mais são descartados antes de chegar ao banco", async () => {
  const limpo = validarEntrada(clienteSchema, {
    ...CLIENTE_VAZIO,
    documento: "11222333000181",
    razao_social: "ACME LTDA",
    nome: "ACME",
    contato_nome: "MARIA LIMA",
    email: "m@acme.com",
    celular: "31998124410",
    tipos: ["cliente", "fornecedor"],
    tiposInativos: [],
    excluidoEm: null,
  });
  assert.equal("tipos" in limpo, false);
  assert.equal("excluidoEm" in limpo, false);
  const db = new FirestoreFalso();
  const gestor = { uid: "u1", email: "", nome: "", perfil: "diretor", perfilNome: "", ativo: true, permissoes: { "cadastros.clientes": ["ver", "criar"] } };
  const id = await salvarCliente(db, gestor, { ...limpo, tipos: ["fornecedor"], itensOferecidos: ["x"] });
  const e = db.ler(`empresas/${id}`);
  assert.deepEqual(e.tipos, ["cliente"]);
  assert.deepEqual(e.itensOferecidos, []);
});

await caso("permissões: lista de itens precisa ser lista de textos", async () => {
  const db = new FirestoreFalso();
  await semear(db);
  const admin = { uid: "a", email: "", nome: "", perfil: "admin", perfilNome: "", ativo: true, permissoes: {} };
  await assert.rejects(salvarPermissoes(db, admin, "staff", [1, 2]), (e) => e.message === MSG_FORMATO);
});

console.log(`${casos} casos passaram`);
