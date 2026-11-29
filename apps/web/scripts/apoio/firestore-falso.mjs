// Firestore e Firebase Auth falsos, em memória, para os testes (scripts/testar-*.mjs).
//
// Imitam só o pedaço da API do Admin SDK que o código usa: coleções, documentos, subcoleções,
// consultas com where/orderBy/limit, grupo de coleções, transações e lotes. A transação aplica as
// gravações só no fim e descarta tudo se a função lançar erro, como a de verdade. O objetivo não é
// reproduzir o Firestore inteiro: é travar as regras de negócio sem rede e sem credencial.
import { randomUUID } from "node:crypto";

const clonar = (v) => {
  if (v instanceof Date) return new Date(v.getTime());
  if (Array.isArray(v)) return v.map(clonar);
  if (v && typeof v === "object") {
    const o = {};
    for (const [k, x] of Object.entries(v)) if (x !== undefined) o[k] = clonar(x);
    return o;
  }
  return v;
};

const valorEm = (obj, campo) => campo.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);

function comparar(a, b) {
  const n = (v) => (v instanceof Date ? v.getTime() : v);
  const x = n(a);
  const y = n(b);
  if (x === y) return 0;
  if (x === undefined || x === null) return -1;
  if (y === undefined || y === null) return 1;
  return x < y ? -1 : 1;
}

function confere(dados, { campo, op, valor }) {
  const v = valorEm(dados, campo);
  switch (op) {
    case "==":
      return v !== undefined && comparar(v, valor) === 0;
    case "!=":
      return v !== undefined && comparar(v, valor) !== 0;
    case "<":
      return v !== undefined && v !== null && comparar(v, valor) < 0;
    case "<=":
      return v !== undefined && v !== null && comparar(v, valor) <= 0;
    case ">":
      return v !== undefined && v !== null && comparar(v, valor) > 0;
    case ">=":
      return v !== undefined && v !== null && comparar(v, valor) >= 0;
    case "in":
      return v !== undefined && valor.some((x) => comparar(v, x) === 0);
    case "array-contains":
      return Array.isArray(v) && v.some((x) => comparar(x, valor) === 0);
    case "array-contains-any":
      return Array.isArray(v) && v.some((x) => valor.some((y) => comparar(x, y) === 0));
    default:
      throw new Error(`firestore-falso: operador ${op} não suportado`);
  }
}

class Snap {
  constructor(ref, dados) {
    this.ref = ref;
    this.id = ref.id;
    this.exists = dados !== undefined;
    this._dados = dados;
  }
  data() {
    return this._dados === undefined ? undefined : clonar(this._dados);
  }
  get(campo) {
    return clonar(valorEm(this._dados, campo));
  }
}

class QuerySnap {
  constructor(docs) {
    this.docs = docs;
    this.size = docs.length;
    this.empty = docs.length === 0;
  }
  forEach(fn) {
    this.docs.forEach(fn);
  }
}

class Consulta {
  constructor(db, caminhos, filtros = [], ordem = [], limite = null) {
    this._db = db;
    this._caminhos = caminhos; // função que devolve os caminhos candidatos
    this._filtros = filtros;
    this._ordem = ordem;
    this._limite = limite;
  }
  where(campo, op, valor) {
    return new Consulta(this._db, this._caminhos, [...this._filtros, { campo, op, valor }], this._ordem, this._limite);
  }
  orderBy(campo, direcao = "asc") {
    return new Consulta(this._db, this._caminhos, this._filtros, [...this._ordem, { campo, direcao }], this._limite);
  }
  limit(n) {
    return new Consulta(this._db, this._caminhos, this._filtros, this._ordem, n);
  }
  select() {
    return this;
  }
  _rodar() {
    let lista = this._caminhos()
      .map((c) => ({ c, d: this._db._docs.get(c) }))
      .filter(({ d }) => this._filtros.every((f) => confere(d, f)));
    // orderBy do Firestore deixa de fora documentos sem o campo.
    for (const { campo } of this._ordem) lista = lista.filter(({ d }) => valorEm(d, campo) !== undefined);
    lista.sort((a, b) => {
      for (const { campo, direcao } of this._ordem) {
        const r = comparar(valorEm(a.d, campo), valorEm(b.d, campo));
        if (r) return direcao === "desc" ? -r : r;
      }
      return a.c < b.c ? -1 : 1;
    });
    if (this._limite !== null) lista = lista.slice(0, this._limite);
    return new QuerySnap(lista.map(({ c, d }) => new Snap(this._db._ref(c), clonar(d))));
  }
  async get() {
    this._db.leituras++;
    return this._rodar();
  }
  count() {
    return { get: async () => ({ data: () => ({ count: this._rodar().size }) }) };
  }
}

class ColRef extends Consulta {
  constructor(db, caminho) {
    const prefixo = `${caminho}/`;
    super(db, () => [...db._docs.keys()].filter((c) => c.startsWith(prefixo) && !c.slice(prefixo.length).includes("/")));
    this.path = caminho;
    this.id = caminho.split("/").pop();
  }
  /** Documento dono da subcoleção (null na coleção raiz), como no Admin SDK. */
  get parent() {
    const p = this.path.split("/");
    return p.length > 1 ? this._db._ref(p.slice(0, -1).join("/")) : null;
  }
  doc(id) {
    return this._db._ref(`${this.path}/${id ?? randomUUID()}`);
  }
  async add(dados) {
    const ref = this.doc();
    await ref.set(dados);
    return ref;
  }
}

class DocRef {
  constructor(db, caminho) {
    this._db = db;
    this.path = caminho;
    this.id = caminho.split("/").pop();
  }
  get parent() {
    return new ColRef(this._db, this.path.split("/").slice(0, -1).join("/"));
  }
  collection(nome) {
    return new ColRef(this._db, `${this.path}/${nome}`);
  }
  async get() {
    this._db.leituras++;
    return new Snap(this, clonar(this._db._docs.get(this.path)));
  }
  async set(dados, opcoes) {
    this._db._gravar([{ tipo: "set", ref: this, dados, opcoes }]);
  }
  async create(dados) {
    this._db._gravar([{ tipo: "create", ref: this, dados }]);
  }
  async update(dados) {
    this._db._gravar([{ tipo: "update", ref: this, dados }]);
  }
  async delete() {
    this._db._gravar([{ tipo: "delete", ref: this }]);
  }
}

function aplicarUpdate(alvo, dados) {
  for (const [k, v] of Object.entries(dados)) {
    if (v === undefined) continue;
    const partes = k.split(".");
    let o = alvo;
    for (const p of partes.slice(0, -1)) o = o[p] && typeof o[p] === "object" ? o[p] : (o[p] = {});
    o[partes[partes.length - 1]] = clonar(v);
  }
}

class Escritor {
  constructor(db) {
    this._db = db;
    this._ops = [];
  }
  set(ref, dados, opcoes) {
    this._ops.push({ tipo: "set", ref, dados, opcoes });
    return this;
  }
  create(ref, dados) {
    this._ops.push({ tipo: "create", ref, dados });
    return this;
  }
  update(ref, dados) {
    this._ops.push({ tipo: "update", ref, dados });
    return this;
  }
  delete(ref) {
    this._ops.push({ tipo: "delete", ref });
    return this;
  }
}

class Transacao extends Escritor {
  async get(alvo) {
    // Regra do Firestore de verdade: na transação, toda leitura vem antes de qualquer gravação.
    if (this._ops.length) throw new Error("firestore-falso: na transação, todas as leituras vêm antes das gravações");
    return alvo.get();
  }
  async getAll(...refs) {
    return Promise.all(refs.map((r) => this.get(r)));
  }
}

class Lote extends Escritor {
  async commit() {
    this._db._gravar(this._ops);
  }
}

export class FirestoreFalso {
  constructor() {
    this._docs = new Map();
    this.leituras = 0;
  }
  collection(nome) {
    return new ColRef(this, nome);
  }
  doc(caminho) {
    return this._ref(caminho);
  }
  collectionGroup(nome) {
    return new Consulta(this, () =>
      [...this._docs.keys()].filter((c) => {
        const p = c.split("/");
        return p.length >= 4 && p[p.length - 2] === nome;
      }),
    );
  }
  _ref(caminho) {
    return new DocRef(this, caminho);
  }
  async getAll(...refs) {
    return Promise.all(refs.map((r) => r.get()));
  }
  batch() {
    return new Lote(this);
  }
  async runTransaction(fn) {
    const tx = new Transacao(this);
    const r = await fn(tx);
    this._gravar(tx._ops);
    return r;
  }
  settings() {}
  /** Aplica uma lista de gravações de uma vez; se uma falhar, nenhuma é aplicada. */
  _gravar(ops) {
    const copia = new Map(this._docs);
    for (const { tipo, ref, dados, opcoes } of ops) {
      const atual = copia.get(ref.path);
      if (tipo === "create") {
        if (atual !== undefined) throw Object.assign(new Error(`6 ALREADY_EXISTS: Document already exists: ${ref.path}`), { code: 6 });
        copia.set(ref.path, clonar(dados));
      } else if (tipo === "set") {
        if (opcoes?.merge && atual) {
          const novo = clonar(atual);
          const mesclar = (a, b) => {
            for (const [k, v] of Object.entries(b)) {
              if (v === undefined) continue;
              if (v && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date) && a[k] && typeof a[k] === "object") mesclar(a[k], v);
              else a[k] = clonar(v);
            }
          };
          mesclar(novo, dados);
          copia.set(ref.path, novo);
        } else copia.set(ref.path, clonar(dados));
      } else if (tipo === "update") {
        if (atual === undefined) throw Object.assign(new Error(`5 NOT_FOUND: No document to update: ${ref.path}`), { code: 5 });
        const novo = clonar(atual);
        aplicarUpdate(novo, dados);
        copia.set(ref.path, novo);
      } else if (tipo === "delete") copia.delete(ref.path);
    }
    this._docs = copia;
  }
  /** Atalho dos testes: grava um documento direto, sem regra nenhuma. */
  semear(caminho, dados) {
    this._docs.set(caminho, clonar(dados));
  }
  /** Atalho dos testes: lê um documento direto. */
  ler(caminho) {
    return clonar(this._docs.get(caminho));
  }
  /** Atalho dos testes: lista os documentos de uma coleção (só o primeiro nível). */
  listar(colecao) {
    const prefixo = `${colecao}/`;
    return [...this._docs.entries()]
      .filter(([c]) => c.startsWith(prefixo) && !c.slice(prefixo.length).includes("/"))
      .map(([c, d]) => ({ id: c.slice(prefixo.length), ...clonar(d) }));
  }
}

const erroAuth = (code, msg) => Object.assign(new Error(msg), { code });

/** Firebase Auth falso: usuários em memória. */
export class AuthFalso {
  constructor() {
    this.usuarios = new Map();
    this.revogados = new Set();
  }
  async createUser({ uid, email, displayName, emailVerified = false, disabled = false, password }) {
    const id = uid ?? randomUUID();
    if (this.usuarios.has(id)) throw erroAuth("auth/uid-already-exists", "uid já existe");
    if ([...this.usuarios.values()].some((u) => u.email === email)) throw erroAuth("auth/email-already-exists", "e-mail já existe");
    const u = {
      uid: id,
      email,
      displayName,
      emailVerified,
      disabled,
      senha: password ?? null,
      // Como o emulador: a conta nova já vem com o último acesso igual à criação.
      metadata: (() => {
        const agora = new Date().toUTCString();
        return { lastSignInTime: agora, creationTime: agora };
      })(),
    };
    this.usuarios.set(id, u);
    return clonar(u);
  }
  async getUser(uid) {
    const u = this.usuarios.get(uid);
    if (!u) throw erroAuth("auth/user-not-found", "usuário não encontrado");
    return clonar(u);
  }
  async getUserByEmail(email) {
    const u = [...this.usuarios.values()].find((x) => x.email === email);
    if (!u) throw erroAuth("auth/user-not-found", "usuário não encontrado");
    return clonar(u);
  }
  async updateUser(uid, dados) {
    const u = this.usuarios.get(uid);
    if (!u) throw erroAuth("auth/user-not-found", "usuário não encontrado");
    if (dados.password !== undefined) u.senha = dados.password;
    for (const k of ["email", "displayName", "emailVerified", "disabled"]) if (dados[k] !== undefined) u[k] = dados[k];
    return clonar(u);
  }
  async deleteUser(uid) {
    this.usuarios.delete(uid);
  }
  async revokeRefreshTokens(uid) {
    this.revogados.add(uid);
  }
}

/** Correio falso: guarda as mensagens em vez de enviar. */
export class CorreioFalso {
  constructor() {
    this.enviados = [];
    this.falhar = false;
  }
  async enviar(msg) {
    if (this.falhar) throw new Error("SMTP indisponível");
    const filaId = `1ab2Cd-${String(this.enviados.length).padStart(6, "0")}-Zz`;
    this.enviados.push({ ...msg, filaId });
    return { filaId, resposta: `250 OK id=${filaId}` };
  }
}
