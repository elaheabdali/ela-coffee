"use client";

import { useEffect, useState } from "react";

export interface MeCustomer {
  id: string;
  phone: string;
  name: string | null;
}

/**
 * The signed-in customer, read from /api/auth/me (Phase 3). Used by
 * the header/drawer account links: while the request is in flight —
 * or when it fails, e.g. auth is not configured — the links present
 * their signed-out state, which is always a safe target.
 */
export function useCustomer(): { customer: MeCustomer | null; loaded: boolean } {
  const [customer, setCustomer] = useState<MeCustomer | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch("/api/auth/me");
        if (!response.ok) return;
        const data = (await response.json()) as { customer?: MeCustomer };
        if (!cancelled && data.customer) setCustomer(data.customer);
      } catch {
        // Signed-out presentation is the fallback — nothing to do.
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return { customer, loaded };
}
