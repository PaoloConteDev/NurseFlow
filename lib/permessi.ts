import type { Profilo } from "./rotazione/types";

type ProfiloRuolo = Pick<Profilo, "ruolo"> | null | undefined;

export function puoConsultare(profilo: ProfiloRuolo): boolean {
  return puoModificare(profilo) || profilo?.ruolo === "visualizzatore";
}

export function puoModificare(profilo: ProfiloRuolo): boolean {
  return puoAmministrare(profilo) || profilo?.ruolo === "collaboratore";
}

export function puoAmministrare(profilo: ProfiloRuolo): boolean {
  return profilo?.ruolo === "amministratore";
}
