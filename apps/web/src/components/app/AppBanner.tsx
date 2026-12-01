"use client";

import { useState, useSyncExternalStore } from "react";
import Image from "next/image";
import { X } from "lucide-react";
import GetAppDialog from "./GetAppDialog";

const KEY = "myexamhub.appBanner.dismissedAt";
const SNOOZE_MS = 14 * 24 * 60 * 60 * 1000; // come back after two weeks

const noSubscribe = () => () => {};

function dismissedRecently(): boolean {
  try {
    const at = Number(localStorage.getItem(KEY));
    return !!at && Date.now() - at < SNOOZE_MS;
  } catch {
    return false;
  }
}

/** Slim, dismissible "get the app" strip under the header on the papers pages. */
export default function AppBanner({ paperId }: { paperId?: string }) {
  // Server render and first paint: hidden, so a dismissed banner never flashes in.
  const wanted = useSyncExternalStore(noSubscribe, () => !dismissedRecently(), () => false);
  const [hidden, setHidden] = useState(false);
  const [open, setOpen] = useState(false);
  const show = wanted && !hidden;

  function dismiss() {
    setHidden(true);
    try {
      localStorage.setItem(KEY, String(Date.now()));
    } catch {
      /* private mode: just hide for this visit */
    }
  }

  return (
    <>
      {show && (
        <div className="border-b border-primary/15 bg-primary/5">
          <div className="container flex max-w-4xl items-center gap-3 px-4 py-2.5">
            <Image src="/images/logo.png" alt="" width={28} height={28} className="h-7 w-7 shrink-0 rounded-[7px]" />
            <p className="min-w-0 flex-1 text-sm text-gray-800">
              <span className="font-semibold">Revise offline</span>
              <span className="hidden sm:inline"> with the MyExamHub app. Save papers and read them without data.</span>
              <span className="sm:hidden"> with the app.</span>
            </p>
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="shrink-0 rounded-lg bg-primary px-3 py-1.5 font-montserrat text-sm font-semibold text-white hover:bg-primary/90"
            >
              Get the app
            </button>
            <button
              type="button"
              onClick={dismiss}
              className="shrink-0 rounded-md p-1 text-gray-400 hover:text-gray-700"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              <span className="sr-only">Dismiss</span>
            </button>
          </div>
        </div>
      )}
      <GetAppDialog intent={open ? "general" : null} paperId={paperId} onClose={() => setOpen(false)} />
    </>
  );
}
