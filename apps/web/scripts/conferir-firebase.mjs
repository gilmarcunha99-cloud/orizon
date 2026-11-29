#!/usr/bin/env node
/**
 * Confere a conexão com o Firebase do ambiente: mostra o projectId e lista as coleções de primeiro nível.
 * Não imprime a credencial. Lê FIREBASE_SERVICE_ACCOUNT_KEY ou apps/web/service-account.json.
 *
 * Uso (dentro de apps/web): node scripts/conferir-firebase.mjs
 */
import { existsSync, readFileSync } from "node:fs";
import { cert, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const bruto = process.env.FIREBASE_SERVICE_ACCOUNT_KEY?.trim() || (existsSync("service-account.json") ? readFileSync("service-account.json", "utf8") : "");
if (!bruto) {
  console.error("Credencial ausente: coloque service-account.json em apps/web ou defina FIREBASE_SERVICE_ACCOUNT_KEY.");
  process.exit(1);
}
const conta = JSON.parse(bruto.replace(/^\uFEFF/, ""));
if (typeof conta.private_key === "string") conta.private_key = conta.private_key.replace(/\\n/g, "\n");

const app = initializeApp({ credential: cert(conta) });
console.log(`Projeto: ${conta.project_id}`);
const colecoes = await getFirestore(app).listCollections();
console.log(`Firestore: ${colecoes.length} coleções${colecoes.length ? `: ${colecoes.map((c) => c.id).join(", ")}` : ""}`);
const { users } = await getAuth(app).listUsers(1);
console.log(`Authentication: respondeu (${users.length ? "há usuários" : "sem usuários ainda"})`);
