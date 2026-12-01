"use client";

import { useSyncExternalStore } from "react";
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from "@headlessui/react";
import { Bookmark, Download, Smartphone, WifiOff, X, Zap } from "lucide-react";
import {
  ANDROID_APP_URL,
  IOS_APP_URL,
  appLink,
  detectMobileOS,
  type MobileOS,
} from "@/lib/app-links";

export type GetAppIntent = "save" | "download" | "general";

const COPY: Record<GetAppIntent, { title: string; body: string }> = {
  save: {
    title: "Save papers in the app",
    body: "Saved papers live in the MyExamHub app, so your list for every course is ready when exams come round.",
  },
  download: {
    title: "Download for offline revision",
    body: "Downloads are in the MyExamHub app. Save this paper to your phone and revise without data or Wi‑Fi.",
  },
  general: {
    title: "Revise anywhere with the app",
    body: "The MyExamHub app keeps your papers on your phone, so you can revise without data or Wi‑Fi.",
  },
};

const BENEFITS = [
  { icon: WifiOff, text: "Offline papers: download once, revise with no data" },
  { icon: Bookmark, text: "Your saved papers in one list, on the same account as this site" },
  { icon: Zap, text: "Open any paper in a couple of taps" },
];

const noSubscribe = () => () => {};

interface Props {
  intent: GetAppIntent | null;
  /** When set, "Open in the app" goes straight to this paper. */
  paperId?: string;
  onClose: () => void;
}

export default function GetAppDialog({ intent, paperId, onClose }: Props) {
  // null during SSR, the real value once hydrated.
  const os: MobileOS = useSyncExternalStore(noSubscribe, detectMobileOS, () => null);

  const copy = COPY[intent ?? "general"];
  const Icon = intent === "download" ? Download : intent === "save" ? Bookmark : Smartphone;
  // On a phone, lead with that phone's store; on desktop show whatever exists.
  const stores = [
    IOS_APP_URL && (os === null || os === "ios") ? { label: "App Store", href: IOS_APP_URL } : null,
    ANDROID_APP_URL && (os === null || os === "android")
      ? { label: "Google Play", href: ANDROID_APP_URL }
      : null,
  ].filter((s): s is { label: string; href: string } => s !== null);

  return (
    <Dialog open={intent !== null} onClose={onClose} className="relative z-50">
      <DialogBackdrop
        transition
        className="fixed inset-0 bg-black/40 transition-opacity duration-200 data-closed:opacity-0"
      />
      <div className="fixed inset-0 flex items-end justify-center p-4 sm:items-center">
        <DialogPanel
          transition
          className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-xl transition duration-200 ease-out data-closed:translate-y-4 data-closed:opacity-0 sm:p-8"
        >
          <button
            type="button"
            onClick={onClose}
            className="absolute right-4 top-4 rounded-md p-1 text-gray-400 hover:text-gray-700 focus-visible:outline-2 focus-visible:outline-primary"
          >
            <X className="h-5 w-5" aria-hidden="true" />
            <span className="sr-only">Close</span>
          </button>

          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Icon className="h-6 w-6" aria-hidden="true" />
          </span>
          <DialogTitle className="mt-4 font-montserrat text-xl font-semibold tracking-tight text-black">
            {copy.title}
          </DialogTitle>
          <p className="mt-2 text-gray-600">{copy.body}</p>

          <ul className="mt-5 space-y-3">
            {BENEFITS.map(({ icon: B, text }) => (
              <li key={text} className="flex items-start gap-3 text-sm text-gray-800">
                <B className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                {text}
              </li>
            ))}
          </ul>

          <div className="mt-6 flex flex-col gap-3">
            {os !== null && (
              <a
                href={appLink(paperId ? `/papers/${paperId}` : "/")}
                className="button inline-flex items-center justify-center gap-2 px-5 py-3 font-montserrat font-semibold text-white"
              >
                Open in the app
              </a>
            )}
            {stores.length > 0 ? (
              <div className="flex flex-wrap gap-3">
                {stores.map((s) => (
                  <a
                    key={s.label}
                    href={s.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex flex-1 items-center justify-center rounded-lg border border-[#2D2D2D] px-4 py-2.5 font-montserrat text-sm font-semibold text-[#2D2D2D] hover:bg-gray-50"
                  >
                    Get it on {s.label}
                  </a>
                ))}
              </div>
            ) : (
              <p className="text-sm text-gray-500">
                The app is coming soon to the App Store and Google Play.
              </p>
            )}
            {os === null && (
              <p className="text-sm text-gray-500">
                On a computer? Open this page on your phone to get the app.
              </p>
            )}
          </div>
        </DialogPanel>
      </div>
    </Dialog>
  );
}
