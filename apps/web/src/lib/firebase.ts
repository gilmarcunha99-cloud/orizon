"use client";

import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, inMemoryPersistence, setPersistence, type Auth } from "firebase/auth";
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
    void setPersistence(auth, inMemoryPersistence);
  }
  return auth;
}
