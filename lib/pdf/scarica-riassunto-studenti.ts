import type { RiassuntoStudenti } from "../rotazione/riassunto-studenti";
import { definizionePdfRiassuntoStudenti } from "./riassunto-studenti-document";

export async function generaPdfRiassuntoStudenti(report: RiassuntoStudenti): Promise<Blob> {
  const [{ default: pdfMake }, { default: font }] = await Promise.all([
    import("pdfmake/build/pdfmake"), import("pdfmake/build/vfs_fonts"),
  ]);
  pdfMake.addVirtualFileSystem(font);
  return pdfMake.createPdf(definizionePdfRiassuntoStudenti(report)).getBlob();
}
