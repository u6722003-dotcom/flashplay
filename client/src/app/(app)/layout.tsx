import type { ReactNode } from "react";
import { AppHeader } from "@/components/AppHeader";
import { UserProvider } from "@/components/UserProvider";

// Frame for every page that needs an account: loads the user, shows the header.
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-8 px-6 py-6">
      <UserProvider>
        <AppHeader />
        {children}
      </UserProvider>
    </main>
  );
}
