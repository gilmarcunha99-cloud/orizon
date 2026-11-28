#!/usr/bin/env node
/**
 * Cria (convida) um usuário Admin no Firebase do ambiente. A pessoa recebe o e-mail de convite com o
 * código de 6 dígitos e o botão para criar a PRÓPRIA senha: nenhuma senha passa pelo chat nem por aqui.
 * Se o e-mail já tiver conta, só garante o perfil Admin e reenvia o convite (enquanto não tiver entrado).
 *
 * Uso (dentro de apps/web, com MAILGRID_*, CODIGO_SEGREDO e NEXT_PUBLIC_APP_URL em .env.local):
 *   npm run criar-admin -- -P homolog email@exemplo.com "Nome da pessoa"
 */
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import nodemailer from "nodemailer";
import { cert, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { gerarCodigo } from "../src/lib/codigos.ts";
import { enviarRegistrando } from "../src/lib/correio.ts";
import { emailConvite } from "../src/lib/emails.ts";
import { extrairIdDaFila } from "../src/lib/fila.ts";
import { chaveUnica } from "../src/lib/unicos.ts";

// Variáveis do .env.local, sem imprimir nenhum valor.
if (existsSync(".env.local")) {
  for (const linha of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = linha.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

const args = process.argv.slice(2);
const i = args.indexOf("-P");
const alias = i >= 0 ? args[i + 1] : null;
const [emailBruto, nomeBruto = ""] = args.filter((_, k) => k !== i && k !== i + 1);
const email = (emailBruto ?? "").trim().toLowerCase();
const nome = nomeBruto.trim().replace(/\s+/g, " ").toLocaleUpperCase("pt-BR");
const projetos = JSON.parse(readFileSync("../../.firebaserc", "utf8")).projects;
if (!alias || !projetos[alias] || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error('Uso: npm run criar-admin -- -P homolog email@exemplo.com "Nome da pessoa"');
  process.exit(1);
}

const bruto = process.env.FIREBASE_SERVICE_ACCOUNT_KEY?.trim() || (existsSync("service-account.json") ? readFileSync("service-account.json", "utf8") : "");
if (!bruto) {
  console.error("Credencial ausente: coloque service-account.json em apps/web ou defina FIREBASE_SERVICE_ACCOUNT_KEY.");
  process.exit(1);
}
const conta = JSON.parse(bruto.replace(/^﻿/, ""));
if (conta.project_id !== projetos[alias]) {
  console.error(`A credencial é do projeto ${conta.project_id}, mas -P ${alias} aponta para ${projetos[alias]}. Nada foi feito.`);
  process.exit(1);
}
if (typeof conta.private_key === "string") conta.private_key = conta.private_key.replace(/\\n/g, "\n");
const segredo = (process.env.CODIGO_SEGREDO ?? "").trim();
if (segredo.length < 16 || !process.env.MAILGRID_USER || !process.env.MAILGRID_PASS) {
  console.error("Configure CODIGO_SEGREDO (16 ou mais caracteres), MAILGRID_USER e MAILGRID_PASS no .env.local.");
  process.exit(1);
}

const app = initializeApp({ credential: cert(conta) });
const auth = getAuth(app);
const db = getFirestore(app);
db.settings({ ignoreUndefinedProperties: true });
console.log(`Projeto: ${conta.project_id}`);

// Conta no Auth: usa a que existir para o e-mail ou cria uma nova.
let usuario;
try {
  usuario = await auth.getUserByEmail(email);
} catch {
  usuario = await auth.createUser({ uid: randomUUID(), email, displayName: nome || undefined, emailVerified: false });
}
if (usuario.metadata.lastSignInTime) console.log("A pessoa já entrou antes: só o perfil Admin será garantido.");

const agora = new Date();
const ref = db.collection("usuarios").doc(usuario.uid);
await db.runTransaction(async (tx) => {
  const s = await tx.get(ref);
  if (s.exists) {
    tx.update(ref, { perfil: "admin", subtipoId: null, ativo: true, atualizadoEm: agora });
  } else {
    tx.create(ref, {
      nome,
      email,
      cpf: null,
      celular: null,
      dataNascimento: null,
      genero: null,
      ativo: true,
      perfil: "admin",
      subtipoId: null,
      conviteEnviadoEm: null,
      criadoEm: agora,
      atualizadoEm: agora,
    });
    tx.set(db.collection("unicos").doc(chaveUnica("email", email)), { colecao: "usuarios", id: usuario.uid, criadoEm: agora });
  }
  tx.create(db.collection("logAuditoria").doc(), { usuarioId: null, acao: "convidar_admin", entidade: "usuario", entidadeId: usuario.uid, dados: { email }, criadoEm: agora });
});
await auth.updateUser(usuario.uid, { disabled: false });

if (!usuario.metadata.lastSignInTime) {
  const porta = parseInt(process.env.MAILGRID_PORT || "587", 10);
  const smtp = nodemailer.createTransport({
    host: process.env.MAILGRID_HOST || "cloud25.mailgrid.net.br",
    port: porta,
    secure: porta === 465,
    auth: { user: process.env.MAILGRID_USER, pass: process.env.MAILGRID_PASS },
  });
  const de = process.env.MAILGRID_FROM || process.env.MAILGRID_USER;
  const correio = {
    async enviar(m) {
      const info = await smtp.sendMail({ from: `"${process.env.MAILGRID_FROM_NAME || "Orizon Pass"}" <${de}>`, to: m.para, subject: m.assunto, html: m.html, text: m.texto });
      return { filaId: extrairIdDaFila(typeof info.response === "string" ? info.response : null) };
    },
  };
  const codigo = await gerarCodigo(db, segredo, email, "convite", agora, true);
  const ok = await enviarRegistrando(db, correio, emailConvite(email, codigo, process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"), usuario.uid);
  if (!ok) {
    console.error("Perfil Admin garantido, mas o convite não saiu. Confira o Mailgrid e rode de novo.");
    process.exit(1);
  }
  await ref.update({ conviteEnviadoEm: agora });
  console.log(`Convite enviado para ${email}. Perfil Admin atribuído.`);
} else {
  console.log(`Perfil Admin garantido para ${email}.`);
}
process.exit(0);
