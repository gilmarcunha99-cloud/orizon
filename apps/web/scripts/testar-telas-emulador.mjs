// Homologação automática das telas: sobe o site (next dev) contra os emuladores do Firebase e confere,
// por HTTP, o que foi homologado à mão em 28/11/2026: login e sessão, código de 6 dígitos, senha,
// o que cada perfil abre, as 10 telas, termos, saúde e o webhook do Mailgrid.
//
// Precisa dos emuladores de Auth e Firestore. Sem eles o teste é pulado, para o `npm test` comum
// continuar rápido e sem Java. Para rodar de verdade (em apps/web):
//   npm run test:telas
// Nenhum e-mail real sai: com emulador, o correio escreve no terminal do servidor, e é de lá que o
// teste lê o código. Usuários e senha são gerados aqui, só para o emulador.
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  console.log("emuladores do Firebase ausentes: telas não testadas aqui (rode npm run test:telas)");
  process.exit(0);
}

const { initializeApp } = await import("firebase-admin/app");
const { getAuth } = await import("firebase-admin/auth");
const { getFirestore } = await import("firebase-admin/firestore");
const { semear } = await import("../src/lib/semente.ts");
const { chaveUnica } = await import("../src/lib/unicos.ts");

const PROJETO = "demo-orizon";
const PORTA = 3011;
const BASE = `http://127.0.0.1:${PORTA}`;
const REMETENTE = "orizon@laks.net.br";
const TOKEN_WEBHOOK = randomBytes(24).toString("hex");
const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// ---------------------------------------------------------------- dados de teste no emulador
const app = initializeApp({ projectId: PROJETO });
const auth = getAuth(app);
const db = getFirestore(app);
await semear(db);

const sufixo = randomBytes(3).toString("hex");
const pessoas = {
  admin: { uid: randomUUID(), email: `admin.${sufixo}@example.com`, nome: "ADMIN DE TESTE", perfil: "admin", cpf: "52998224725", celular: "31998124410" },
  coordenador: { uid: randomUUID(), email: `coord.${sufixo}@example.com`, nome: "COORDENADORA DE TESTE", perfil: "coordenador", cpf: "11144477735", celular: "31977776666" },
};
const agora = new Date();
for (const p of Object.values(pessoas)) {
  await auth.createUser({ uid: p.uid, email: p.email, displayName: p.nome, emailVerified: true });
  await db.collection("usuarios").doc(p.uid).set({
    nome: p.nome,
    email: p.email,
    cpf: p.cpf,
    celular: p.celular,
    dataNascimento: "1985-03-10",
    genero: "Feminino",
    ativo: true,
    perfil: p.perfil,
    subtipoId: null,
    conviteEnviadoEm: null,
    criadoEm: agora,
    atualizadoEm: agora,
  });
  await db.collection("unicos").doc(chaveUnica("email", p.email)).set({ colecao: "usuarios", id: p.uid, criadoEm: agora });
}

const emuladorAuth = `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1`;
async function postJson(url, corpo, cabecalhos = {}) {
  return fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...cabecalhos }, body: JSON.stringify(corpo), redirect: "manual" });
}
async function cookieDe(uid) {
  const r = await postJson(`${emuladorAuth}/accounts:signInWithCustomToken?key=demo`, { token: await auth.createCustomToken(uid), returnSecureToken: true });
  const { idToken } = await r.json();
  return `__session=${await auth.createSessionCookie(idToken, { expiresIn: 3600 * 1000 })}`;
}
const sessao = { admin: await cookieDe(pessoas.admin.uid), coordenador: await cookieDe(pessoas.coordenador.uid) };

// ---------------------------------------------------------------- site
let saida = "";
const servidor = spawn(process.execPath, [path.join(web, "node_modules/next/dist/bin/next"), "dev", "--webpack", "-p", String(PORTA), "-H", "127.0.0.1"], {
  cwd: web,
  env: {
    ...process.env,
    NEXT_PUBLIC_APP_ENV: "local",
    NEXT_PUBLIC_APP_URL: BASE,
    NEXT_PUBLIC_FIREBASE_API_KEY: "demo-chave-local",
    NEXT_PUBLIC_FIREBASE_PROJECT_ID: PROJETO,
    NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: `${PROJETO}.firebaseapp.com`,
    NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST: process.env.FIREBASE_AUTH_EMULATOR_HOST,
    FIREBASE_SERVICE_ACCOUNT_KEY: "",
    CODIGO_SEGREDO: randomBytes(24).toString("hex"),
    MAILGRID_FROM: REMETENTE,
    MAILGRID_WEBHOOK_TOKEN: TOKEN_WEBHOOK,
    NEXT_TELEMETRY_DISABLED: "1",
  },
});
servidor.stdout.on("data", (d) => (saida += d));
servidor.stderr.on("data", (d) => (saida += d));

function parar() {
  if (servidor.exitCode !== null) return;
  // No Windows o next dev deixa processos filhos: derruba a árvore inteira.
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(servidor.pid), "/T", "/F"]);
  else servidor.kill("SIGTERM");
}
async function falhar(nome, e) {
  console.error(`FALHOU: ${nome}\n  ${e.stack ?? e}\n--- fim da saída do servidor ---\n${saida.slice(-1500)}`);
  parar();
  process.exit(1);
}

const get = (caminho, cookie) => fetch(BASE + caminho, { headers: cookie ? { cookie } : {}, redirect: "manual" });
const destino = (r) => (r.headers.get("location") ?? "").replace(BASE, "");

let pronto = false;
for (let i = 0; i < 90 && !pronto; i++) {
  await new Promise((r) => setTimeout(r, 1000));
  pronto = await get("/api/saude").then((r) => r.ok, () => false);
}
if (!pronto) await falhar("subir o site", new Error("o site não respondeu em 90 segundos"));

let casos = 0;
async function caso(nome, fn) {
  casos++;
  try {
    await fn();
  } catch (e) {
    await falhar(nome, e);
  }
}

await caso("saúde: simples e completa (Firestore responde)", async () => {
  const r = await get("/api/saude?completo=1");
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true, ambiente: "local", versao: "1.0.0", firebase: "ok" });
});

await caso("páginas públicas abrem; rota protegida sem sessão vai para /entrar", async () => {
  for (const u of ["/entrar", "/esqueci-senha", "/criar-senha", "/termos", "/privacidade"]) assert.equal((await get(u)).status, 200, u);
  assert.ok((await (await get("/termos")).text()).includes("Termos de uso"));
  const r = await get("/m/cadastros.clientes");
  assert.equal(r.status, 307);
  assert.equal(destino(r), "/entrar");
  assert.equal(destino(await get("/primeiro-acesso")), "/entrar");
});

await caso("Admin: início leva à primeira funcionalidade e as 10 telas abrem com os dados", async () => {
  const r = await get("/inicio", sessao.admin);
  assert.equal(destino(r), "/m/plataforma.asaas");
  const telas = ["perfis", "subtipos", "usuarios", "clientes", "fornecedores", "patrocinadores", "servicos", "mercadorias", "equipamentos"].map((t) => `/m/cadastros.${t}`);
  for (const u of [...telas, "/m/plataforma.permissoes"]) assert.equal((await get(u, sessao.admin)).status, 200, u);
  const perfis = await (await get("/m/cadastros.perfis", sessao.admin)).text();
  for (const nome of ["Diretor(a)", "Auxiliares", "Visitante"]) assert.ok(perfis.includes(nome), nome);
  const usuarios = await (await get("/m/cadastros.usuarios", sessao.admin)).text();
  assert.ok(usuarios.includes("COORDENADORA DE TESTE"));
  for (const u of ["/m/cadastros.usuarios/novo", "/m/cadastros.clientes/novo", "/m/cadastros.fornecedores/novo", "/m/cadastros.patrocinadores/novo", `/m/cadastros.usuarios/${pessoas.coordenador.uid}`])
    assert.equal((await get(u, sessao.admin)).status, 200, u);
  assert.equal((await get("/m/cadastros.clientes/nao-existe-000", sessao.admin)).status, 404);
});

await caso("Coordenadora: abre o que a matriz libera e recebe 404 no resto", async () => {
  assert.equal(destino(await get("/inicio", sessao.coordenador)), "/m/cadastros.fornecedores");
  for (const u of ["/m/cadastros.fornecedores", "/m/cadastros.servicos", "/m/cadastros.fornecedores/novo"]) assert.equal((await get(u, sessao.coordenador)).status, 200, u);
  for (const u of ["/m/cadastros.clientes", "/m/cadastros.usuarios", "/m/cadastros.perfis", "/m/plataforma.permissoes"]) assert.equal((await get(u, sessao.coordenador)).status, 404, u);
});

const senhaNova = `Tt1!${randomBytes(8).toString("hex")}`;
await caso("Esqueci minha senha: não revela cadastro, manda código, espera 60 s, grava a senha", async () => {
  const email = pessoas.coordenador.email;
  assert.equal((await postJson(`${BASE}/api/codigo`, { email: `ninguem.${sufixo}@example.com` })).status, 200);
  assert.ok(!saida.includes(`ninguem.${sufixo}`), "e-mail sem cadastro não recebe nada");
  assert.equal((await postJson(`${BASE}/api/codigo`, { email })).status, 200);
  const de = saida.lastIndexOf(`[correio local] para ${email}`);
  assert.ok(de >= 0, "o código foi para o terminal, não para o e-mail real");
  const codigo = saida.slice(de).match(/Código: (\d{6})/)[1];
  const denovo = await postJson(`${BASE}/api/codigo`, { email });
  assert.equal(denovo.status, 400);
  assert.match((await denovo.json()).erro, /^Aguarde \d+ segundos para pedir outro código\.$/);

  const errado = codigo === "000000" ? "111111" : "000000";
  const r1 = await postJson(`${BASE}/api/codigo/conferir`, { email, codigo: errado });
  assert.equal((await r1.json()).erro, "Código inválido ou expirado. Peça um novo.");
  assert.equal((await postJson(`${BASE}/api/codigo/conferir`, { email, codigo })).status, 200);
  const fraca = await postJson(`${BASE}/api/senha`, { email, codigo, senha: "fraca" });
  assert.equal((await fraca.json()).erro, "A senha não atende às regras de segurança.");
  assert.equal((await postJson(`${BASE}/api/senha`, { email, codigo, senha: senhaNova })).status, 200);
  assert.equal((await postJson(`${BASE}/api/senha`, { email, codigo, senha: senhaNova })).status, 400, "código gasto");
});

await caso("login: senha errada recusada pelo Auth; certa vira sessão; sem Manter conectado o cookie é de navegador", async () => {
  const email = pessoas.coordenador.email;
  const entrar = (password) => postJson(`${emuladorAuth}/accounts:signInWithPassword?key=demo`, { email, password, returnSecureToken: true });
  assert.equal((await entrar(`${senhaNova}x`)).status, 400);
  const { idToken } = await (await entrar(senhaNova)).json();
  const r = await postJson(`${BASE}/api/sessao`, { idToken, manter: false });
  assert.equal(r.status, 200);
  const cabecalho = r.headers.get("set-cookie") ?? "";
  assert.match(cabecalho, /__session=/);
  assert.match(cabecalho, /HttpOnly/i);
  assert.doesNotMatch(cabecalho, /Max-Age/i);
  const comPrazo = await postJson(`${BASE}/api/sessao`, { idToken, manter: true });
  assert.match(comPrazo.headers.get("set-cookie") ?? "", /Max-Age=1209600/i, "14 dias");
  assert.equal(destino(await get("/inicio", cabecalho.split(";")[0])), "/m/cadastros.fornecedores");
  const u = (await db.collection("usuarios").doc(pessoas.coordenador.uid).get()).data();
  assert.ok(u.ultimoAcessoEm, "último acesso gravado no login");
  assert.equal((await postJson(`${BASE}/api/sessao`, { idToken: "invalido" })).status, 401);
});

await caso("usuário inativo: não cria sessão e a sessão antiga deixa de abrir o painel", async () => {
  await db.collection("usuarios").doc(pessoas.coordenador.uid).update({ ativo: false });
  const { idToken } = await (await postJson(`${emuladorAuth}/accounts:signInWithPassword?key=demo`, { email: pessoas.coordenador.email, password: senhaNova, returnSecureToken: true })).json();
  assert.equal((await postJson(`${BASE}/api/sessao`, { idToken })).status, 403);
  assert.equal(destino(await get("/m/cadastros.fornecedores", sessao.coordenador)), "/entrar");
});

await caso("webhook do Mailgrid: nosso sem token 401, de outro sistema 200 e ignorado, nosso com token aceito", async () => {
  const url = `${BASE}/api/webhooks/mailgrid`;
  assert.equal((await postJson(url, { msgid: "x", status: 1, email_de: REMETENTE })).status, 401);
  const alheio = await postJson(url, [{ msgid: "x", status: 0, email_de: "contato@outro-sistema.example.com" }]);
  assert.equal(alheio.status, 200);
  assert.equal((await alheio.json()).ignorados, 1);
  const nosso = await postJson(url, { msgid: "id-que-nao-existe", status: 1, email_de: REMETENTE }, { Authorization: `Bearer ${TOKEN_WEBHOOK}` });
  assert.deepEqual(await nosso.json(), { ok: true, processados: 1, ignorados: 0, aplicados: 0, semCorrespondencia: 1 });
});

await caso("cabeçalhos de segurança presentes", async () => {
  const h = (await get("/entrar")).headers;
  assert.equal(h.get("x-frame-options"), "DENY");
  assert.equal(h.get("x-content-type-options"), "nosniff");
  assert.ok(h.get("strict-transport-security"));
  assert.equal(h.get("x-powered-by"), null);
});

parar();
console.log(`${casos} casos passaram`);
process.exit(0);
