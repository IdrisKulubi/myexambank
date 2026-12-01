"use client";

import {
  FileText,
  ListChecks,
  LogOut,
  Monitor,
  Moon,
  Sun,
  UploadCloud,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut } from "@/lib/auth-client";
import { setThemePref, useThemePref, type ThemePref } from "@/lib/theme";
import { Avatar, AvatarFallback, AvatarImage } from "./avatar";
import { Button } from "./button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./dropdown-menu";

const THEME_OPTIONS: { value: ThemePref; label: string; Icon: typeof Sun }[] = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "system", label: "System", Icon: Monitor },
];

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0][0] + (parts[1]?.[0] ?? "")).toUpperCase();
}

export function UserNav({
  image,
  name,
  email,
}: {
  image?: string | null;
  name: string;
  email: string;
}) {
  const router = useRouter();
  const theme = useThemePref();

  async function handleSignOut() {
    await signOut();
    router.push("/");
    router.refresh();
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className="relative h-10 gap-2 rounded-full px-1 sm:pr-3"
          aria-label="Account menu"
        >
          <Avatar className="h-9 w-9">
            {image ? <AvatarImage src={image} alt={name} /> : null}
            <AvatarFallback className="bg-primary text-sm font-semibold text-white">
              {initials(name)}
            </AvatarFallback>
          </Avatar>
          <span className="hidden max-w-[10rem] truncate text-base font-medium text-[#2D2D2D] font-montserrat md:inline">
            {name}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-56 bg-white" align="end" forceMount>
        <DropdownMenuLabel className="font-normal">
          <div className="flex flex-col space-y-1">
            <p className="text-sm font-medium leading-none text-black">
              {name}
            </p>
            <p className="truncate text-xs leading-none text-gray-600">
              {email}
            </p>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          asChild
          className="hover:cursor-pointer hover:bg-gray-100"
        >
          <Link href="/papers">
            <FileText className="mr-2 h-4 w-4 text-black" />
            <span className="text-black">Papers</span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="hover:cursor-pointer hover:bg-gray-100">
          <Link href="/upload">
            <UploadCloud className="mr-2 h-4 w-4 text-black" />
            <span className="text-black">Upload a paper</span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="hover:cursor-pointer hover:bg-gray-100">
          <Link href="/uploads">
            <ListChecks className="mr-2 h-4 w-4 text-black" />
            <span className="text-black">My uploads</span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs font-medium text-gray-500">
          Appearance
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={theme}
          onValueChange={(v) => setThemePref(v as ThemePref)}
        >
          {THEME_OPTIONS.map(({ value, label, Icon }) => (
            <DropdownMenuRadioItem
              key={value}
              value={value}
              className="hover:cursor-pointer hover:bg-gray-100 focus:bg-gray-100"
            >
              <Icon className="mr-2 h-4 w-4 text-black" />
              <span className="text-black">{label}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => {
            void handleSignOut();
          }}
          className="hover:cursor-pointer hover:bg-gray-100"
        >
          <LogOut className="mr-2 h-4 w-4 text-black" />
          <span className="text-black">Sign out</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
