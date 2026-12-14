import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "NurseFlow · Corsi, esami e tirocini",
  description: "Gestione didattica per corsi, calendario delle lezioni, esami e tirocini infermieristici.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="it">
      <body className="antialiased">{children}</body>
    </html>
  );
}
