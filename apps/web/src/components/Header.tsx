"use client";

import {
  Disclosure,
  DisclosureButton,
  DisclosurePanel,
} from "@headlessui/react";
import { Bars3Icon, XMarkIcon } from "@heroicons/react/24/outline";
import { UploadCloud } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "@/lib/auth-client";
import Logo from "./common/Logo";
import { UserNav } from "./common/UserNav";

type NavigationItem = {
  name: string;
  href: string;
};

const navigation: NavigationItem[] = [
  { name: "How it works", href: "#how" },
  { name: "Features", href: "#features" },
];

export default function Header() {
  const { data: session, isPending } = useSession();
  const user = session?.user;
  const pathname = usePathname();
  const onPapers = pathname?.startsWith("/papers");

  return (
    <Disclosure as="nav">
      {({ open }) => (
        <>
          <div className="flex items-center bg-white h-16 sm:h-20">
            {/* Full width: logo pinned to the left edge, account to the right edge. */}
            <div className="w-full px-4 sm:px-6 lg:px-10">
              <div className="relative flex h-16 items-center justify-between">
                <div className="flex sm:hidden shrink-0 items-center">
                  <Logo isMobile={true} />
                </div>
                <div className="sm:flex hidden shrink-0 items-center">
                  <Logo />
                </div>
                {pathname === "/" && (
                  <div className="flex flex-1 items-center justify-center">
                    <div className="hidden sm:ml-6 sm:block">
                      <ul className="flex space-x-28">
                        {navigation.map((item) => (
                          <li key={item.name}>
                            <Link
                              href={item.href}
                              className="text-[#2D2D2D] text-center text-xl not-italic font-normal leading-[normal]"
                            >
                              {item.name}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
                <div className="hidden sm:flex gap-6 items-center sm:ml-6">
                  {pathname !== "/upload" && (
                    <Link
                      href="/upload"
                      className="inline-flex items-center gap-2 text-[#2D2D2D] text-xl font-normal font-montserrat hover:text-primary"
                    >
                      <UploadCloud className="h-5 w-5" aria-hidden="true" />
                      Upload
                    </Link>
                  )}
                  {isPending ? (
                    <div className="h-10 w-10 animate-pulse rounded-full bg-gray-200" />
                  ) : user ? (
                    <>
                      {!onPapers && (
                        <Link
                          href="/papers"
                          className="text-white text-center text-xl not-italic font-normal leading-[normal] font-montserrat px-[22px] py-[11px] button"
                        >
                          Browse papers
                        </Link>
                      )}
                      <UserNav
                        image={user.image}
                        name={user.name || "Account"}
                        email={user.email}
                      />
                    </>
                  ) : (
                    <>
                      <Link
                        href="/sign-in"
                        className="border rounded-lg border-solid border-[#2D2D2D] text-[#2D2D2D] text-center text-xl not-italic font-normal leading-[normal] font-montserrat px-[22px] py-2.5"
                      >
                        Sign in
                      </Link>
                      {!onPapers && (
                        <Link
                          href="/papers"
                          className="text-white text-center text-xl not-italic font-normal leading-[normal] font-montserrat px-[22px] py-[11px] button"
                        >
                          Browse papers
                        </Link>
                      )}
                    </>
                  )}
                </div>
                <div className="flex items-center gap-2 sm:hidden">
                  {user ? (
                    <UserNav
                      image={user.image}
                      name={user.name || "Account"}
                      email={user.email}
                    />
                  ) : null}
                  <DisclosureButton className="relative inline-flex items-center justify-center rounded-md p-2 text-gray-500 focus:outline-hidden focus:ring-2 focus:ring-inset focus:ring-primary">
                    <span className="absolute -inset-0.5" />
                    <span className="sr-only">Open main menu</span>
                    {open ? (
                      <XMarkIcon className="block h-6 w-6" aria-hidden="true" />
                    ) : (
                      <Bars3Icon className="block h-6 w-6" aria-hidden="true" />
                    )}
                  </DisclosureButton>
                </div>
              </div>
            </div>
          </div>

          <DisclosurePanel className="sm:hidden">
            <div className="space-y-1 px-4 pb-3 pt-2 flex flex-col gap-3 items-start">
              {pathname === "/" &&
                navigation.map((item) => (
                  <DisclosureButton
                    key={item.name}
                    as={Link}
                    href={item.href}
                    className="text-[#2D2D2D] text-center text-xl not-italic font-normal leading-[normal]"
                  >
                    {item.name}
                  </DisclosureButton>
                ))}
              <Link
                href="/upload"
                className="inline-flex items-center gap-2 text-[#2D2D2D] text-xl font-normal font-montserrat"
              >
                <UploadCloud className="h-5 w-5" aria-hidden="true" />
                Upload a paper
              </Link>
              {user ? (
                <Link
                  href="/papers"
                  className="text-white text-center text-xl not-italic font-normal leading-[normal] font-montserrat px-5 py-1.5 button"
                >
                  Browse papers
                </Link>
              ) : (
                <div className="flex gap-6 items-center">
                  <Link
                    href="/sign-in"
                    className="border rounded-lg border-solid border-[#2D2D2D] text-[#2D2D2D] text-center text-xl not-italic font-normal leading-[normal] font-montserrat px-5 py-[5px]"
                  >
                    Sign in
                  </Link>
                  {!onPapers && (
                    <Link
                      href="/papers"
                      className="text-white text-center text-xl not-italic font-normal leading-[normal] font-montserrat px-5 py-1.5 button"
                    >
                      Browse papers
                    </Link>
                  )}
                </div>
              )}
            </div>
          </DisclosurePanel>
        </>
      )}
    </Disclosure>
  );
}
