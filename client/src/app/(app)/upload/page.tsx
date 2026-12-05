import type { Metadata } from "next";
import { UploadForm } from "@/components/UploadForm";

export const metadata: Metadata = { title: "Upload · FlashPlay" };

export default function UploadPage() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">Upload a document</h1>
      <UploadForm />
    </div>
  );
}
