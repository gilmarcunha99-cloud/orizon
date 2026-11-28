import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { cert, getApp, getApps, initializeApp, type App, type ServiceAccount } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

/**
 * Admin SDK do Firebase, só no servidor (mesmo desenho do Vinco).
 * A credencial vem de FIREBASE_SERVICE_ACCOUNT_KEY (JSON numa variável, no host) ou do arquivo
 * service-account.json em apps/web (desenvolvimento local, fora do git).
 * A inicialização é preguiçosa: o `next build` importa este módulo sem credencial.
 */

const ARQUIVO = "service-account.json";

/** Remove BOM e espaços que editores e área de transferência às vezes colam no valor. */
function limpar(s: string) {
  return (s.charCodeAt(0) === 0xfeff ? s.slice(1) : s).trim();
}

/** true quando existe credencial configurada (não abre nem valida o conteúdo). */
export function firebaseAdminConfigurado(): boolean {
  return Boolean(process.env.FIREBASE_SERVICE_ACCOUNT_KEY?.trim()) || existsSync(join(process.cwd(), ARQUIVO));
}

function credencial() {
  const bruto = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  let conta: { private_key?: string };
  if (bruto && bruto.trim()) {
    conta = JSON.parse(limpar(bruto));
  } else {
    try {
      conta = JSON.parse(limpar(readFileSync(join(process.cwd(), ARQUIVO), "utf8")));
    } catch {
      throw new Error(`Credencial do Firebase ausente: defina FIREBASE_SERVICE_ACCOUNT_KEY ou coloque ${ARQUIVO} em apps/web.`);
    }
  }
  // Em alguns hosts a chave privada chega com \n escapado.
  if (typeof conta.private_key === "string") conta.private_key = conta.private_key.replace(/\n/g, "\n");
  return cert(conta as unknown as ServiceAccount);
}

let app: App | undefined;
let db: Firestore | undefined;

function adminApp(): App {
  if (!app) app = getApps().length ? getApp() : initializeApp({ credential: credencial() });
  return app;
}

export function adminAuth(): Auth {
  return getAuth(adminApp());
}

export function adminDb(): Firestore {
  if (!db) {
    db = getFirestore(adminApp());
    // Campo opcional não informado vira ausente, em vez de travar a gravação.
    db.settings({ ignoreUndefinedProperties: true });
  }
  return db;
}
