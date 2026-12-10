"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ClipboardList, FileCheck2, Lightbulb, LogIn, Settings } from "lucide-react";
import LogoLoader from "@/components/common/LogoLoader";
import { useSession } from "@/lib/auth-client";
import { getMe } from "@/lib/api-client";

const NAV = [
  { href: "/admin/uploads", label: "Uploads", icon: FileCheck2 },
  { href: "/admin/requests", label: "Requests", icon: Lightbulb },
  { href: "/admin/surveys", label: "Surveys", icon: ClipboardList },
  { href: "/admin/settings", label: "Settings", icon: Settings },
] as const;

type Access = "checking" | "admin" | "denied";

/** One admin area: signed-in + admin check once, then a sidebar and the page. */
export default function AdminShell({ children }: { children: React.ReactNode }) {
  const { data: session, isPending } = useSession();
  const pathname = usePathname();
  const [access, setAccess] = useState<Access>("checking");

  const signedIn = !!session;
  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    getMe()
      .then(({ user }) => !cancelled && setAccess(user.role === "admin" ? "admin" : "denied"))
      .catch(() => !cancelled && setAccess("denied"));
    return () => {
      cancelled = true;
    };
  }, [signedIn]);

  if (isPending || (signedIn && access === "checking")) {
    return (
      <div className="flex justify-center py-24">
        <LogoLoader size={56} label="Loading" />
      </div>
    );
  }

  if (!signedIn) {
    return (
      <div className="container max-w-md px-4 py-16">
        <div className="rounded-2xl border border-[#EAECF0] bg-white p-8 text-center shadow-sm">
          <p className="font-montserrat text-lg font-semibold text-black">Sign in to continue</p>
          <Link
            href={`/sign-in?redirect=${encodeURIComponent(pathname || "/admin")}`}
            className="button mt-4 inline-flex items-center gap-2 px-5 py-2.5 font-montserrat font-semibold text-white"
          >
            <LogIn className="h-5 w-5" aria-hidden="true" />
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  if (access === "denied") {
    return (
      <div className="container max-w-md px-4 py-16">
        <p className="rounded-2xl bg-white px-6 py-10 text-center text-gray-600">This page is for admins only.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:py-10 md:flex-row md:gap-10">
      <nav aria-label="Admin" className="md:sticky md:top-6 md:w-52 md:shrink-0 md:self-start">
        <p className="mb-3 hidden px-3 font-montserrat text-xs font-semibold uppercase tracking-wider text-gray-500 md:block">
          Admin
        </p>
        <ul className="flex gap-2 overflow-x-auto md:flex-col md:gap-1">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || pathname?.startsWith(`${href}/`);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-2.5 whitespace-nowrap rounded-xl px-3.5 py-2.5 font-montserrat text-sm font-semibold transition-colors ${
                    active ? "bg-primary text-white" : "text-gray-700 hover:bg-white"
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}
