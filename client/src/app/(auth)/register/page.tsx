import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthForm } from "@/components/AuthForm";

export const metadata: Metadata = { title: "Create account · FlashPlay" };

export default function RegisterPage() {
  return (
    <>
      <h1 className="text-xl font-semibold">Create your account</h1>
      <Suspense>
        <AuthForm mode="register" />
      </Suspense>
    </>
  );
}
