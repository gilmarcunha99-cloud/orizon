"use client";

import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, getAuth, inMemoryPersistence, setPersistence, type Auth } from "firebase/auth";
import { firebaseWeb } from "./env";

/**
 * SDK web do Firebase, só no navegador e só para o login (e-mail e senha).
 * A sessão de verdade é o cookie httpOnly emitido por /api/sessao; o SDK não guarda nada no navegador.
 */
let auth: Auth | undefined;

export function authWeb(): Auth {
  if (!auth) {
    const app: FirebaseApp = getApps().length ? getApp() : initializeApp(firebaseWeb);
    auth = getAuth(app);
    // Emulador local do Auth (só em desenvolvimento, quando a variável pública existe).
    const emulador = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST;
    if (emulador && process.env.NODE_ENV !== "production") connectAuthEmulator(auth, `http://${emulador}`, { disableWarnings: true });
    void setPersistence(auth, inMemoryPersistence);
  }
  return auth;
}
