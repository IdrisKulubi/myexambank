import type { Metadata } from "next";
import Link from "next/link";
import LegalPage from "@/components/LegalPage";
import { SUPPORT_EMAIL } from "@/lib/site";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Support and FAQ",
  description: "Get help with MyExamHub: contact support, report a problem, and answers to common questions.",
  path: "/support",
});

/** Public support page. Used as the App Store / Google Play support URL. */
export default function SupportPage() {
  return (
    <LegalPage title="Support">
      <p>
        Need help with MyExamHub? Email us at{" "}
        <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>{" "}
        and we&apos;ll get back to you. In
        the app you can also go to <strong>Me → Contact Support</strong>.
      </p>

      <h2>Report a problem</h2>
      <p>
        Found a wrong, broken or missing page in a paper, or something not working? In the app, go
        to <strong>Me → Report a Problem</strong>. Your report includes your app version and device
        type, which helps us fix it faster.
      </p>

      <h2>Common questions</h2>

      <h3 className="font-semibold text-gray-900">I can&apos;t find a paper</h3>
      <p>
        Search by course code (for example BBIT 1103) or part of the course name. If the paper still
        isn&apos;t there, you can add it: go to <strong>Upload a Paper</strong> in the app or{" "}
        <Link href="/upload">upload it on the website</Link>.
      </p>

      <h3 className="font-semibold text-gray-900">How do uploads work?</h3>
      <p>
        Upload a PDF, a Word file or photos of each page, then add the course code, name and year.
        Every upload is checked by the MyExamHub team before it appears in search. You can follow
        yours under <strong>Me → My Uploads</strong>.
      </p>

      <h3 className="font-semibold text-gray-900">Can I read papers offline?</h3>
      <p>
        Yes. Save a paper with the bookmark button and it stays on your phone, so you can open it
        from <strong>Me → Saved Papers</strong> without data.
      </p>

      <h3 className="font-semibold text-gray-900">I can&apos;t sign in</h3>
      <p>
        MyExamHub uses Sign in with Google or Apple. Check that you have an internet connection and
        are using the latest version of the app. If it still fails, email us and tell us which
        sign-in option you used and what you see.
      </p>

      <h3 className="font-semibold text-gray-900">How do I delete my account?</h3>
      <p>
        In the app, go to <strong>Me → Delete Account</strong>. This permanently removes your
        account and sign-in sessions. You can also email us to ask for your data to be deleted.
      </p>

      <h2>Policies</h2>
      <p>
        Read our <Link href="/privacy">Privacy Policy</Link> and{" "}
        <Link href="/terms">Terms of Service</Link>.
      </p>
    </LegalPage>
  );
}
