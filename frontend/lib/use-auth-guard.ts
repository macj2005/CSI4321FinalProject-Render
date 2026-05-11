"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getSessionUser } from "@/lib/frontend-api";
import type { UserProfile } from "@/lib/frontend-api";

export function useAuthGuard(): { user: UserProfile | null; isChecking: boolean } {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isChecking, setIsChecking] = useState(true);

  useEffect(() => {
    let isMounted = true;
    void getSessionUser()
      .then((sessionUser) => {
        if (!isMounted) {
          return;
        }
        if (!sessionUser) {
          router.replace(`/login?next=${encodeURIComponent(pathname)}`);
          return;
        }
        setUser(sessionUser);
      })
      .finally(() => {
        if (!isMounted) {
          return;
        }
        setIsChecking(false);
      });
    return () => {
      isMounted = false;
    };
  }, [pathname, router]);

  return { user, isChecking };
}
