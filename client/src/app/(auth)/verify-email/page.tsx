import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/components/PageStatus";
import { VerifyEmail } from "@/components/VerifyEmail";

export const metadata: Metadata = { title: "Confirm e-mail · FlashPlay" };

export default function Page() {
  return (
    <>
      <h1 className="text-xl font-semibold">Confirm your e-mail</h1>
      <Suspense fallback={<Loading />}>
        <VerifyEmail />
      </Suspense>
    </>
  );
}
