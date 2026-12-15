import type { ReportCoppie } from "../rotazione/report-coppie";
import { definizionePdfReportCoppie } from "./report-coppie-document";

export async function generaPdfReportCoppie(report: ReportCoppie): Promise<Blob> {
  const [{ default: pdfMake }, { default: font }] = await Promise.all([
    import("pdfmake/build/pdfmake"), import("pdfmake/build/vfs_fonts"),
  ]);
  pdfMake.addVirtualFileSystem(font);
  return pdfMake.createPdf(definizionePdfReportCoppie(report)).getBlob();
}
