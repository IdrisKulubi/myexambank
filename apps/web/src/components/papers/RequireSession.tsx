"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/auth-client";
import LogoLoader from "@/components/common/LogoLoader";

/** Client-side gate: redirects to /sign-in when there is no session. */
export default function RequireSession({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { data: session, isPending } = useSession();

  useEffect(() => {
    if (!isPending && !session) router.replace("/sign-in");
  }, [isPending, session, router]);

  if (isPending || !session) {
    return (
      <div className="flex justify-center py-24">
        <LogoLoader size={64} />
      </div>
    );
  }

  return <>{children}</>;
}
