import type { Metadata } from "next";
import { Oswald, Poppins } from "next/font/google";
import { appEnv } from "@/lib/env";
import "./globals.css";

// Fontes da marca servidas pelo próprio site (next/font baixa no build; nada é pedido ao Google no navegador).
const poppins = Poppins({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--oz-fonte-poppins", display: "swap" });
const oswald = Oswald({ subsets: ["latin"], weight: ["500", "600"], variable: "--oz-fonte-oswald", display: "swap" });

export const metadata: Metadata = {
  title: "Orizon Pass",
  description: "Orizon Pass: plataforma de eventos esportivos Orizon Sports.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" className={`${poppins.variable} ${oswald.variable}`}>
      <body>
        {appEnv !== "prod" && (
          <div className="env-banner" role="note">
            {appEnv === "homolog" ? "Ambiente de homologação: dados de teste" : "Ambiente local de desenvolvimento"}
          </div>
        )}
        {children}
      </body>
    </html>
  );
}
