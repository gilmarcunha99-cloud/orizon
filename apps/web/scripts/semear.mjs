#!/usr/bin/env node
/**
 * Grava os dados de referência (perfis do sistema, sub-tipos e termos 1.0) num projeto Firebase.
 * Idempotente: só cria o que falta e não desfaz o que o Admin mudou depois.
 *
 * Uso (dentro de apps/web): node scripts/semear.mjs -P homolog     (ou -P prod)
 * O alias precisa bater com o projeto da credencial (.firebaserc), para nunca semear o projeto errado.
 */
import { existsSync, readFileSync } from "node:fs";
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { semear } from "../src/lib/semente.ts";

const i = process.argv.indexOf("-P");
const alias = i >= 0 ? process.argv[i + 1] : null;
const projetos = JSON.parse(readFileSync("../../.firebaserc", "utf8")).projects;
if (!alias || !projetos[alias]) {
  console.error(`Informe o projeto: -P ${Object.keys(projetos).join(" ou -P ")}`);
  process.exit(1);
}

const bruto = process.env.FIREBASE_SERVICE_ACCOUNT_KEY?.trim() || (existsSync("service-account.json") ? readFileSync("service-account.json", "utf8") : "");
if (!bruto) {
  console.error("Credencial ausente: coloque service-account.json em apps/web ou defina FIREBASE_SERVICE_ACCOUNT_KEY.");
  process.exit(1);
}
const conta = JSON.parse(bruto.replace(/^\uFEFF/, ""));
if (conta.project_id !== projetos[alias]) {
  console.error(`A credencial é do projeto ${conta.project_id}, mas -P ${alias} aponta para ${projetos[alias]}. Nada foi gravado.`);
  process.exit(1);
}
if (typeof conta.private_key === "string") conta.private_key = conta.private_key.replace(/\\n/g, "\n");

console.log(`Projeto: ${conta.project_id}`);
const db = getFirestore(initializeApp({ credential: cert(conta) }));
const criados = await semear(db);
console.log(criados ? `${criados} documentos criados.` : "Nada a criar: os dados de referência já estavam lá.");
