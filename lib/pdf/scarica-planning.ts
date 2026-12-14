import type { ReportPlanning } from "../rotazione/planning-report";
import { definizionePdfPlanning } from "./planning-document";

export async function generaPdfPlanning(report: ReportPlanning): Promise<Blob> {
  // Motore PDF e font inclusi nell'app, caricati solo al primo download.
  // Nessun invio di dati a servizi esterni o nuove scritture su Supabase.
  const [{ default: pdfMake }, { default: font }] = await Promise.all([
    import("pdfmake/build/pdfmake"), import("pdfmake/build/vfs_fonts"),
  ]);
  pdfMake.addVirtualFileSystem(font);
  return pdfMake.createPdf(definizionePdfPlanning(report)).getBlob();
}
