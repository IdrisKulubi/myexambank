import { ANDROID_APP_URL, IOS_APP_URL, type MobileOS } from "@/lib/app-links";

type Store = "ios" | "android";

const APPLE_PATH =
  "M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701";

function AppleLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d={APPLE_PATH} fill="currentColor" />
    </svg>
  );
}

/** The four-colour Play triangle. */
function PlayLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path fill="#4285F4" d="M1.337.924a1.486 1.486 0 0 0-.112.568v21.017c0 .217.045.419.124.6l11.155-11.087L1.337.924z" />
      <path fill="#34A853" d="M13.544 10.989l3.258-3.238L3.45.195a1.466 1.466 0 0 0-.946-.179l11.04 10.973z" />
      <path fill="#FBBC04" d="M22.018 13.298l-3.919 2.218-3.515-3.493 3.543-3.521 3.891 2.202a1.49 1.49 0 0 1 0 2.594z" />
      <path fill="#EA4335" d="M13.544 13.056l-11 10.933c.298.036.612-.016.906-.183l13.324-7.54-3.23-3.21z" />
    </svg>
  );
}

const STORES: Record<Store, { href: string | null; eyebrow: string; name: string; label: string }> = {
  ios: { href: IOS_APP_URL, eyebrow: "Download on the", name: "App Store", label: "Download MyExamHub on the App Store" },
  android: { href: ANDROID_APP_URL, eyebrow: "GET IT ON", name: "Google Play", label: "Get MyExamHub on Google Play" },
};

/**
 * Shown in place of the Google Play badge while the Android listing is still in review.
 * Same footprint as a real badge, but light and dashed so it clearly isn't a link yet.
 */
function PlayComingSoon({ big }: { big: boolean }) {
  return (
    <div
      role="note"
      aria-label="MyExamHub for Android is coming soon to Google Play"
      className={`inline-flex select-none items-center gap-2.5 rounded-xl border border-dashed border-gray-400 bg-white/70 text-gray-900 backdrop-blur-sm ${
        big ? "h-[60px] px-5" : "h-12 px-4"
      }`}
    >
      <PlayLogo className={`${big ? "h-7 w-7" : "h-6 w-6"} opacity-90`} />
      <span className="flex flex-col items-start leading-none" aria-hidden="true">
        <span
          className={`inline-flex items-center gap-1.5 font-semibold uppercase tracking-wide text-[#188038] ${big ? "text-xs" : "text-[10px]"}`}
        >
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#34A853] opacity-75" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[#34A853]" />
          </span>
          Coming soon to
        </span>
        <span className={`mt-1 font-semibold tracking-tight ${big ? "text-2xl" : "text-lg"}`}>Google Play</span>
      </span>
    </div>
  );
}

interface Props {
  /** On a phone, show only that phone's store. null (desktop or unknown) shows every store that has a link. */
  os?: MobileOS;
  size?: "md" | "lg";
  className?: string;
}

/**
 * App Store / Google Play badges. The App Store badge renders only when its URL is set;
 * until the Play Store URL is set, a "coming soon" placeholder stands in for Google Play.
 */
export default function StoreBadges({ os = null, size = "md", className }: Props) {
  const stores = (["ios", "android"] as const).filter((s) => STORES[s].href && (os === null || os === s));
  const playComingSoon = !ANDROID_APP_URL && (os === null || os === "android");
  if (stores.length === 0 && !playComingSoon) return null;

  const big = size === "lg";
  return (
    <div className={`flex flex-wrap items-center gap-3 ${className ?? ""}`}>
      {stores.map((s) => {
        const store = STORES[s];
        return (
          <a
            key={s}
            href={store.href!}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={store.label}
            className={`inline-flex items-center gap-2.5 rounded-xl border border-[#A6A6A6] bg-black text-white transition-transform duration-100 hover:bg-[#1d1d1f] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
              big ? "h-[60px] px-5" : "h-12 px-4"
            }`}
          >
            {s === "ios" ? (
              <AppleLogo className={big ? "h-8 w-8" : "h-6 w-6"} />
            ) : (
              <PlayLogo className={big ? "h-7 w-7" : "h-6 w-6"} />
            )}
            <span className="flex flex-col items-start leading-none" aria-hidden="true">
              <span className={`font-medium ${big ? "text-xs" : "text-[10px]"} ${s === "android" ? "tracking-wide" : ""}`}>
                {store.eyebrow}
              </span>
              <span className={`mt-1 font-semibold tracking-tight ${big ? "text-2xl" : "text-lg"}`}>{store.name}</span>
            </span>
          </a>
        );
      })}
      {playComingSoon && <PlayComingSoon big={big} />}
    </div>
  );
}
