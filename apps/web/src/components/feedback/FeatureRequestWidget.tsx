"use client";

import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from "@headlessui/react";
import { CheckCircle2, Lightbulb, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useState, type FormEvent } from "react";
import { submitFeatureRequest } from "@/lib/api-client";
import { useSession } from "@/lib/auth-client";

const PHONE_RE = /^\+?[0-9][0-9 ()-]{6,22}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Floating "Request a feature" button (bottom-right on every page, landing included)
 * that opens a small form. Signed-in students are identified by their account;
 * visitors are asked for an email so we can follow up.
 */
export default function FeatureRequestWidget() {
  const pathname = usePathname();
  const { data: session } = useSession();
  const [open, setOpen] = useState(false);
  const [experience, setExperience] = useState("");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  // Admins read requests here; don't float over their table.
  if (pathname?.startsWith("/admin")) return null;

  const signedInEmail = session?.user.email;

  function close() {
    setOpen(false);
    // Start fresh next time, but only after a successful send.
    if (sent) {
      setSent(false);
      setExperience("");
      setMessage("");
    }
    setError(null);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (sending) return;
    if (!message.trim()) return setError("Tell us what you'd like to see.");
    if (!signedInEmail && !EMAIL_RE.test(email.trim())) return setError("Enter a valid email so we can follow up.");
    if (phone.trim() && !PHONE_RE.test(phone.trim())) return setError("Check your phone number, or leave it blank.");

    setSending(true);
    setError(null);
    try {
      await submitFeatureRequest({
        message: message.trim(),
        experience: experience.trim() || null,
        email: signedInEmail ? null : email.trim(),
        phone: phone.trim() || null,
      });
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't send. Please try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="button fixed bottom-4 right-4 z-40 inline-flex items-center gap-2 px-4 py-3 font-montserrat text-sm font-semibold text-white sm:bottom-6 sm:right-6"
        aria-label="Request a feature"
      >
        <Lightbulb className="h-5 w-5" aria-hidden="true" />
        <span className="hidden sm:inline">Request a feature</span>
      </button>

      <Dialog open={open} onClose={close} className="relative z-50">
        <DialogBackdrop transition className="fixed inset-0 bg-black/40 duration-200 ease-out data-closed:opacity-0" />
        <div className="fixed inset-0 flex items-end justify-center p-0 sm:items-center sm:p-4">
          <DialogPanel
            transition
            className="relative max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white p-6 shadow-xl duration-200 ease-out data-closed:translate-y-4 data-closed:opacity-0 sm:max-w-md sm:rounded-2xl"
          >
            <button
              type="button"
              onClick={close}
              className="absolute right-3 top-3 rounded-full p-2 text-gray-500 hover:bg-gray-100"
              aria-label="Close"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>

            {sent ? (
              <div className="py-6 text-center" role="status">
                <CheckCircle2 className="mx-auto h-14 w-14 text-primary" aria-hidden="true" />
                <DialogTitle className="mt-4 font-montserrat text-xl font-semibold text-black">
                  Thanks, we got it
                </DialogTitle>
                <p className="mt-2 text-gray-600">We read every request and use them to decide what to build next.</p>
                <button
                  type="button"
                  onClick={close}
                  className="button mt-6 px-6 py-2.5 font-montserrat font-semibold text-white"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={onSubmit} noValidate>
                <DialogTitle className="pr-8 font-montserrat text-xl font-semibold text-black">
                  What should we add?
                </DialogTitle>
                <p className="mt-1 text-sm text-gray-600">Tell us how it&apos;s going and what you&apos;d love to see on MyExamHub.</p>

                <label className="mt-5 block text-sm font-medium text-gray-800" htmlFor="fr-experience">
                  How&apos;s your experience so far? <span className="font-normal text-gray-500">(optional)</span>
                </label>
                <textarea
                  id="fr-experience"
                  value={experience}
                  onChange={(e) => setExperience(e.target.value)}
                  rows={2}
                  maxLength={2000}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 focus:border-primary focus:ring-primary"
                />

                <label className="mt-4 block text-sm font-medium text-gray-800" htmlFor="fr-message">
                  What would you like us to add?
                </label>
                <textarea
                  id="fr-message"
                  value={message}
                  onChange={(e) => {
                    setMessage(e.target.value);
                    if (error) setError(null);
                  }}
                  rows={4}
                  maxLength={2000}
                  required
                  placeholder="e.g. marking schemes, notes for each unit, dark mode…"
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 focus:border-primary focus:ring-primary"
                />

                {signedInEmail ? (
                  <p className="mt-3 text-xs text-gray-500">Sent with your account email ({signedInEmail}).</p>
                ) : (
                  <>
                    <label className="mt-4 block text-sm font-medium text-gray-800" htmlFor="fr-email">
                      Your email
                    </label>
                    <input
                      id="fr-email"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (error) setError(null);
                      }}
                      maxLength={254}
                      required
                      className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 focus:border-primary focus:ring-primary"
                    />
                  </>
                )}

                <label className="mt-4 block text-sm font-medium text-gray-800" htmlFor="fr-phone">
                  Phone number <span className="font-normal text-gray-500">(optional)</span>
                </label>
                <input
                  id="fr-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (error) setError(null);
                  }}
                  maxLength={24}
                  placeholder="e.g. 0712 345 678"
                  aria-describedby="fr-phone-hint"
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 focus:border-primary focus:ring-primary"
                />
                <p id="fr-phone-hint" className="mt-1 text-xs text-gray-500">
                  Makes it easy for us to reach you if we need to clarify your request. We won&apos;t use it for anything else.
                </p>

                {error && (
                  <p role="alert" className="mt-3 text-sm text-red-700">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={sending}
                  className="button mt-5 w-full px-5 py-3 font-montserrat font-semibold text-white disabled:opacity-60"
                >
                  {sending ? "Sending…" : "Send request"}
                </button>
              </form>
            )}
          </DialogPanel>
        </div>
      </Dialog>
    </>
  );
}
