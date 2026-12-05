import type { DocumentSummary } from "@/lib/api";

export const FILE_TYPE_LABEL: Record<DocumentSummary["fileType"], string> = {
  pdf: "PDF",
  docx: "Word",
  pptx: "PowerPoint",
  txt: "Text",
  md: "Markdown",
};

// "12 pages", "1 slide", or nothing for types without pages.
export function unitsLabel(doc: Pick<DocumentSummary, "fileType" | "units">): string | null {
  if (doc.fileType === "pdf") return `${doc.units} ${doc.units === 1 ? "page" : "pages"}`;
  if (doc.fileType === "pptx") return `${doc.units} ${doc.units === 1 ? "slide" : "slides"}`;
  return null;
}
