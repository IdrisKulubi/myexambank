import type { Metadata } from "next";
import Link from "next/link";
import LegalPage from "@/components/LegalPage";
import { SUPPORT_EMAIL } from "@/lib/site";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Terms of Use",
  description: "The terms for using the MyExamHub app and website, uploading papers and reporting content.",
  path: "/terms",
});

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Use">
      <p>
        By using the MyExamHub app or website you agree to these terms. If you do not agree,
        please do not use MyExamHub.
      </p>

      <h2>Using MyExamHub</h2>
      <ul>
        <li>MyExamHub is for personal study. Do not resell or bulk-download papers.</li>
        <li>Keep your account to yourself and do not try to access other people&apos;s accounts.</li>
        <li>Do not attempt to disrupt, scrape or reverse-engineer the service.</li>
      </ul>

      <h2>Uploads</h2>
      <p>
        Only approved uploaders can add papers. If you upload, you confirm you are allowed to
        share the material, and that it contains no personal information about other people. We
        may remove any upload and suspend uploader access at our discretion.
      </p>

      <h2>Reporting content</h2>
      <p>
        If a paper is wrong, mislabelled, or should not be on MyExamHub, report it from the app
        under <strong>Me → Report a problem</strong> or by emailing{" "}
        <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>. We review reports and remove
        content that breaks these terms.
      </p>

      <h2>No guarantees</h2>
      <p>
        Papers are provided as-is to help you revise. We do our best to keep them accurate, but
        we cannot guarantee that every paper is complete or correct, and MyExamHub is not
        affiliated with or endorsed by any university unless stated.
      </p>

      <h2>Ending your account</h2>
      <p>
        You can delete your account at any time from the app. We may suspend accounts that break
        these terms. See our <Link href="/privacy">Privacy Policy</Link> for what happens to your
        data.
      </p>

      <h2>Changes</h2>
      <p>If we change these terms we will update the date at the top of this page.</p>

      <h2>Contact</h2>
      <p>
        <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
      </p>
    </LegalPage>
  );
}
