import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthForm } from "@/components/AuthForm";

export const metadata: Metadata = { title: "Log in · FlashPlay" };

export default function LoginPage() {
  return (
    <>
      <h1 className="text-xl font-semibold">Log in</h1>
      {/* AuthForm reads ?next= from the URL, which needs a Suspense boundary */}
      <Suspense>
        <AuthForm mode="login" />
      </Suspense>
    </>
  );
}
