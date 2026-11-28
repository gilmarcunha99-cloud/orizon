/** Configuração por ambiente. Os valores vêm das variáveis do host (ou de .env.local). */
export type AppEnv = "local" | "homolog" | "prod";

export const appEnv: AppEnv = (process.env.NEXT_PUBLIC_APP_ENV as AppEnv) || "local";

/** Configuração pública do SDK web do Firebase (não é segredo: vai para o navegador). */
export const firebaseWeb = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ?? "",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? "",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? "",
};

/** false enquanto o projeto Firebase do ambiente não estiver configurado. */
export const firebaseConfigurado = Boolean(firebaseWeb.apiKey && firebaseWeb.projectId);

export const appVersion = process.env.NEXT_PUBLIC_APP_VERSION ?? "1.0.0";

// Supabase: some na tarefa 1.15 da migração, quando nenhuma tela usar mais.
export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
export const supabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);
