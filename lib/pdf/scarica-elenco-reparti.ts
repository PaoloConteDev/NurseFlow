import { definizionePdfElencoReparti, type ElencoReparti } from "./elenco-reparti-document";

export async function generaPdfElencoReparti(elenco: ElencoReparti): Promise<Blob> {
  const [{ default: pdfMake }, { default: font }] = await Promise.all([
    import("pdfmake/build/pdfmake"), import("pdfmake/build/vfs_fonts"),
  ]);
  pdfMake.addVirtualFileSystem(font);
  return pdfMake.createPdf(definizionePdfElencoReparti(elenco)).getBlob();
}
