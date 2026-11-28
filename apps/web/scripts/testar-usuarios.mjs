// Trava a tela 2.1 Usuários (spec 04): um cadastro por CPF, um perfil por pessoa, CPF/celular/e-mail
// que não repetem, Atleta e Visitante fora da web, regras do perfil Admin, convite por código.
//
// Uso (em apps/web): node scripts/testar-usuarios.mjs
import assert from "node:assert/strict";
import { AuthFalso, CorreioFalso, FirestoreFalso } from "./apoio/firestore-falso.mjs";

const U = await import("../src/lib/usuarios.ts");
const { semear } = await import("../src/lib/semente.ts");
const { SemPermissao } = await import("../src/lib/acesso.ts");
const { processarWebhook } = await import("../src/lib/webhookMailgrid.ts");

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
const rejeita = (p, msg) => assert.rejects(p, (e) => (typeof msg === "function" ? msg(e) : e.message === msg) || (console.error("veio:", e.message), false));

const admin = { uid: "adm", email: "adm@x.com", nome: "ADM", perfil: "admin", perfilNome: "Admin", ativo: true, permissoes: {} };
const gestor = { ...admin, uid: "ges", perfil: "diretor", permissoes: { "cadastros.usuarios": ["ver", "criar", "editar"] } };
const leitor = { ...admin, uid: "lei", perfil: "coordenador", permissoes: { "cadastros.usuarios": ["ver"] } };

async function base() {
  const db = new FirestoreFalso();
  await semear(db);
  const auth = new AuthFalso();
  const correio = new CorreioFalso();
  db.semear("usuarios/adm", { nome: "ADM", email: "adm@x.com", perfil: "admin", ativo: true, cpf: "11144477735", celular: "31911112222" });
  db.semear("unicos/cpf_11144477735", { colecao: "usuarios", id: "adm" });
  db.semear("unicos/celular_31911112222", { colecao: "usuarios", id: "adm" });
  await auth.createUser({ uid: "adm", email: "adm@x.com" });
  return { db, auth, correio, segredo: "segredo-de-teste-com-mais-de-16", siteUrl: "https://homolog.exemplo.com.br" };
}
const pessoa = (extra = {}) => ({
  nome: " ana   souza ",
  email: "Ana@X.com",
  cpf: "529.982.247-25",
  celular: "(31) 99812-4410",
  data_nascimento: "1990-05-20",
  genero: "Feminino",
  ativo: true,
  perfil: "coordenador",
  subtipo_id: "coordenador-marketing",
  ficha: null,
  ...extra,
});

await caso("cadastrar: padroniza, cria conta, reserva CPF/celular/e-mail, manda convite com código e loga", async () => {
  const d = await base();
  const r = await U.salvarUsuario(d, gestor, pessoa());
  assert.equal(r.convite, "enviado");
  const u = d.db.ler(`usuarios/${r.id}`);
  assert.equal(u.nome, "ANA SOUZA");
  assert.equal(u.email, "ana@x.com");
  assert.equal(u.cpf, "52998224725");
  assert.equal(u.celular, "31998124410");
  assert.equal(u.perfil, "coordenador");
  assert.ok(u.conviteEnviadoEm instanceof Date);
  assert.equal(d.auth.usuarios.get(r.id).email, "ana@x.com");
  for (const k of ["cpf_52998224725", "celular_31998124410", `email_${encodeURIComponent("ana@x.com")}`]) assert.equal(d.db.ler(`unicos/${k}`).id, r.id, k);
  const [m] = d.correio.enviados;
  assert.equal(m.tipo, "convite");
  assert.match(m.html, /criar-senha\?email=ana%40x\.com&amp;codigo=\d{6}/);
  assert.ok(d.db.listar("logAuditoria").some((l) => l.acao === "usuario.criar" && l.entidadeId === r.id));
});

await caso("permissão: sem criar não cadastra; só ver não edita", async () => {
  const d = await base();
  await rejeita(U.salvarUsuario(d, leitor, pessoa()), (e) => e instanceof SemPermissao && e.message === "Você não tem permissão para cadastrar usuários.");
  await rejeita(U.salvarUsuario(d, leitor, pessoa({ id: "adm" })), (e) => e instanceof SemPermissao);
  assert.equal(d.auth.usuarios.size, 1, "nenhuma conta criada");
});

await caso("CPF, e-mail e celular não repetem; a conta criada é desfeita quando a gravação falha", async () => {
  const d = await base();
  await U.salvarUsuario(d, gestor, pessoa());
  await rejeita(U.salvarUsuario(d, gestor, pessoa({ email: "outra@x.com", celular: "31988887777" })), "Já existe uma pessoa cadastrada com esse CPF.");
  await rejeita(U.salvarUsuario(d, gestor, pessoa({ cpf: "111.444.777-35", celular: "31988887777" })), "Já existe um usuário com esse e-mail.");
  await rejeita(
    U.salvarUsuario(d, gestor, pessoa({ email: "bia@x.com", cpf: "390.533.447-05", celular: "(31) 91111-2222" })),
    "Esse celular já está no cadastro de ADM.",
  );
  assert.equal(d.auth.usuarios.size, 2, "admin + Ana; as tentativas recusadas não deixaram conta");
  assert.equal(d.db.listar("usuarios").length, 2);
});

await caso("Atleta e Visitante não são cadastrados pela web; Atleta existente é editado", async () => {
  const d = await base();
  await rejeita(U.salvarUsuario(d, gestor, pessoa({ perfil: "atleta", subtipo_id: "" })), "O perfil Atleta só entra pelo cadastro no celular ou pela planilha em 3.3 Inscrições.");
  await rejeita(U.salvarUsuario(d, gestor, pessoa({ perfil: "visitante", subtipo_id: "" })), "O perfil Visitante só entra pelo cadastro no celular.");
  const r = await U.salvarUsuario(d, gestor, pessoa());
  await rejeita(U.salvarUsuario(d, gestor, pessoa({ id: r.id, perfil: "atleta", subtipo_id: "" })), "O perfil Atleta só entra pelo cadastro no celular ou pela planilha em 3.3 Inscrições.");
  d.db.semear(`usuarios/${r.id}`, { ...d.db.ler(`usuarios/${r.id}`), perfil: "atleta", subtipoId: null });
  const ficha = {
    cidade: "belo horizonte",
    uf: "MG",
    camiseta: "M",
    grupo: "corre bh",
    emergencia_nome: "joão",
    emergencia_celular: "31977776666",
    tipo_sanguineo: "O+",
    saude_obs: "",
    responsavel_nome: "x",
    responsavel_cpf: "1",
    responsavel_celular: "1",
  };
  await U.salvarUsuario(d, gestor, pessoa({ id: r.id, perfil: "atleta", subtipo_id: "", ficha }));
  const f = d.db.ler(`usuarios/${r.id}`).fichaAtleta;
  assert.equal(f.cidade, "BELO HORIZONTE");
  assert.equal(f.emergenciaNome, "JOÃO");
  assert.equal(f.responsavelNome, "", "maior de idade não guarda responsável");
});

await caso("ficha do atleta menor exige responsável", async () => {
  const d = await base();
  const ano = new Date().getFullYear() - 15;
  const ficha = { cidade: "BH", uf: "MG", camiseta: "P", grupo: "", emergencia_nome: "MÃE", emergencia_celular: "31977776666", tipo_sanguineo: "", saude_obs: "", responsavel_nome: "", responsavel_cpf: "", responsavel_celular: "" };
  await rejeita(U.salvarUsuario(d, gestor, pessoa({ data_nascimento: `${ano}-01-01`, ficha })), "Atleta menor de 18 anos: informe nome, CPF e celular do responsável legal.");
});

await caso("perfil Admin: só o Admin dá ou tira; ninguém tira o próprio Admin nem se inativa", async () => {
  const d = await base();
  await rejeita(U.salvarUsuario(d, gestor, pessoa({ perfil: "admin", subtipo_id: "" })), "Somente o Admin pode dar ou tirar o perfil Admin.");
  const r = await U.salvarUsuario(d, admin, pessoa({ perfil: "admin", subtipo_id: "" }));
  await rejeita(U.salvarUsuario(d, gestor, pessoa({ id: r.id, perfil: "diretor", subtipo_id: "" })), "Somente o Admin pode dar ou tirar o perfil Admin.");
  const eu = { nome: "ADM", email: "adm@x.com", cpf: "11144477735", celular: "31911112222", data_nascimento: "1980-01-01", genero: "Masculino", ativo: true, perfil: "admin", subtipo_id: "", ficha: null, id: "adm" };
  await rejeita(U.salvarUsuario(d, admin, { ...eu, perfil: "diretor" }), "Você não pode tirar o seu próprio perfil Admin.");
  await rejeita(U.salvarUsuario(d, admin, { ...eu, ativo: false }), "Você não pode inativar o seu próprio usuário.");
});

await caso("sub-tipo precisa ser do perfil; inativar desliga a conta no Auth", async () => {
  const d = await base();
  await rejeita(U.salvarUsuario(d, gestor, pessoa({ subtipo_id: "terceiros-auxiliar-mkt" })), "O sub-tipo não pertence a esse perfil.");
  const r = await U.salvarUsuario(d, gestor, pessoa());
  await U.salvarUsuario(d, gestor, pessoa({ id: r.id, ativo: false, celular: "31955554444" }));
  assert.equal(d.auth.usuarios.get(r.id).disabled, true);
  assert.ok(d.auth.revogados.has(r.id));
  assert.equal(d.db.ler("unicos/celular_31998124410"), undefined, "celular antigo liberado");
  assert.equal(d.db.ler("unicos/celular_31955554444").id, r.id);
});

await caso("convite que não sai: cadastro fica, ficha mostra sem convite e reenvio funciona depois", async () => {
  const d = await base();
  d.correio.falhar = true;
  const r = await U.salvarUsuario(d, gestor, pessoa());
  assert.equal(r.convite, "falhou");
  assert.deepEqual(await U.situacaoAcesso(d.db, d.auth, r.id), { acesso: "sem_convite", quando: null });
  d.correio.falhar = false;
  assert.equal(await U.reenviarConvite(d, gestor, r.id), "Convite reenviado para ana@x.com.");
  const s = await U.situacaoAcesso(d.db, d.auth, r.id);
  assert.equal(s.acesso, "convite_enviado");
  assert.equal(s.naoEntregue, null);
  await rejeita(U.reenviarConvite(d, leitor, r.id), (e) => e instanceof SemPermissao);
});

await caso("convite que voltou (bounce no webhook) aparece na ficha; quem já entrou não recebe convite", async () => {
  const d = await base();
  const r = await U.salvarUsuario(d, gestor, pessoa());
  const filaId = d.correio.enviados[0].filaId;
  await processarWebhook(d.db, {
    segredo: "tok",
    remetente: "orizon@laks.net.br",
    autorizacao: "Bearer tok",
    corpo: JSON.stringify({ msgid: filaId, status: 0, email_de: "orizon@laks.net.br", mensagem: "550 caixa inexistente" }),
  });
  assert.equal((await U.situacaoAcesso(d.db, d.auth, r.id)).naoEntregue, "550 caixa inexistente");
  d.auth.usuarios.get(r.id).metadata.lastSignInTime = new Date(Date.now() + 60000).toUTCString();
  assert.equal((await U.situacaoAcesso(d.db, d.auth, r.id)).acesso, "acessou");
  await rejeita(U.reenviarConvite(d, gestor, r.id), 'Essa pessoa já criou a senha e acessou o sistema. Se esqueceu a senha, ela usa "Esqueci minha senha".');
});

await caso("lista e ficha: sem excluídos, com sub-tipo e inscrições como atleta", async () => {
  const d = await base();
  const r = await U.salvarUsuario(d, gestor, pessoa());
  d.db.semear("usuarios/x", { nome: "EXCLUIDO", email: "e@x.com", perfil: "staff", ativo: false, excluidoEm: new Date() });
  d.db.semear("eventos/ev1", { nome: "CORRIDA DA SERRA", dataInicio: "2026-12-10" });
  d.db.semear(`eventos/ev1/papeis/${r.id}_atleta`, { usuarioId: r.id, perfil: "atleta", origem: "importacao" });
  const lista = await U.listarUsuarios(d.db, leitor);
  assert.deepEqual(lista.map((u) => u.nome), ["ADM", "ANA SOUZA"]);
  assert.equal(lista[1].subtipo, "Marketing");
  const ficha = await U.carregarUsuario(d.db, leitor, r.id);
  assert.equal(ficha.dados.cpf, "52998224725");
  assert.deepEqual(ficha.inscricoes, [{ evento: "CORRIDA DA SERRA", data: "2026-12-10", origem: "importacao" }]);
  assert.equal(await U.carregarUsuario(d.db, leitor, "x"), null);
  await rejeita(U.listarUsuarios(d.db, { ...leitor, permissoes: {} }), (e) => e instanceof SemPermissao);
});

console.log(`${casos} casos passaram`);
