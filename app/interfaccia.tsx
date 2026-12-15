import type { ReactNode } from "react";
import type { Gruppo } from "@/lib/rotazione/types";

/** Elementi grafici comuni a tutte le sezioni del gestionale. */
export const pulsante = "h-11 rounded-lg px-4 shadow-none";
export const pulsanteSecondario = `${pulsante} bg-white`;

export function Intestazione({ titolo, sottotitolo, children }: { titolo: string; sottotitolo?: ReactNode; children?: ReactNode }) {
  return <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
    <div className="min-w-0"><h1 className="text-[26px] font-semibold leading-tight tracking-tight">{titolo}</h1>{sottotitolo && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{sottotitolo}</p>}</div>
    {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
  </div>;
}

export function Pannello({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`min-w-0 rounded-2xl bg-white p-5 ${className}`}>{children}</div>;
}

export function BadgeCanale({ canale }: { canale: Gruppo | undefined }) {
  if (!canale) return <span className="text-muted-foreground">—</span>;
  return <span aria-label={`Canale ${canale}`} className={`inline-block rounded-md px-2 py-0.5 text-xs font-semibold ${canale === "A" ? "bg-canale-a text-canale-a-testo" : "bg-canale-b text-canale-b-testo"}`}>{canale}</span>;
}

/** Barra decorativa: il valore è sempre riportato anche nel testo accanto. */
export function Barra({ quota, piena = false, className = "h-2" }: { quota: number; piena?: boolean; className?: string }) {
  return <div aria-hidden="true" className={`overflow-hidden rounded-full bg-secondary ${className}`}><div className={`h-full rounded-full ${piena ? "bg-red-500" : "bg-primary"}`} style={{ width: `${Math.min(100, Math.max(0, quota * 100))}%` }} /></div>;
}
