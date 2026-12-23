"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, ApiError, type Notifications, type User } from "@/lib/api";

// Loads the logged-in user once for all app pages and shares it through React context.
// The page is always rendered; until the user has loaded, useUser() returns null and
// components show a placeholder. (Next.js needs the page in the render tree to prerender it.)
const UserContext = createContext<User | null>(null);

export function useUser(): User | null {
  return useContext(UserContext);
}

// Counts for the badges in the header: friend requests and challenges waiting for you.
const NotificationsContext = createContext<Notifications>({ requests: 0, challenges: 0 });
export function useNotifications() {
  return useContext(NotificationsContext);
}

type Me = { user: User; notifications: Notifications };

// Reloads the user from the API, for example after a quiz added points.
const RefreshContext = createContext<() => Promise<void>>(async () => {});
export function useRefreshUser() {
  return useContext(RefreshContext);
}

export function UserProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [notifications, setNotifications] = useState<Notifications>({ requests: 0, challenges: 0 });
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const me = await api<Me>("/auth/me");
    setUser(me.user);
    setNotifications(me.notifications);
  }, []);

  useEffect(() => {
    api<Me>("/auth/me")
      .then((me) => {
        setUser(me.user);
        setNotifications(me.notifications);
      })
      .catch((err) => {
        // Cookie expired or invalid: back to the login page, then return here.
        if (err instanceof ApiError && err.status === 401) {
          router.replace(`/login?next=${encodeURIComponent(window.location.pathname)}`);
        } else {
          setError(err instanceof ApiError ? err.message : "Could not load your account");
        }
      });
  }, [router]);

  return (
    <UserContext.Provider value={user}>
      <RefreshContext.Provider value={refresh}>
        <NotificationsContext.Provider value={notifications}>
        {error && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
        {children}
        </NotificationsContext.Provider>
      </RefreshContext.Provider>
    </UserContext.Provider>
  );
}
