import type { Metadata } from "next";
import LegalPage from "@/components/LegalPage";
import { SUPPORT_EMAIL } from "@/lib/site";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Privacy Policy",
  description: "What the MyExamHub app and website collect, why, and how to delete your account and data.",
  path: "/privacy",
});

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy">
      <p>
        MyExamHub helps students find past exam papers and CATs. This policy explains what
        information the MyExamHub app and website collect, why, and the choices you have.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li>
          <strong>Account details.</strong> When you sign in with Google or Apple we receive your
          name, email address and, if available, your profile photo. If you use Apple&apos;s
          &quot;Hide My Email&quot;, we only see the relay address Apple gives us.
        </li>
        <li>
          <strong>Sign-in sessions.</strong> To keep you signed in we store a session record,
          which includes the IP address and device/browser type used to sign in.
        </li>
        <li>
          <strong>Uploads.</strong> If you are an approved uploader, the papers you upload are
          stored and linked to your account.
        </li>
        <li>
          <strong>Problem reports.</strong> When you report a problem in the app, we store what
          you write, the type of problem, your app version and device platform, linked to your
          account so we can look into it.
        </li>
      </ul>
      <p>
        We do not collect your contacts, location, or payment details, we do not show ads, and we
        do not use third-party analytics or advertising trackers.
      </p>

      <h2>How we use it</h2>
      <ul>
        <li>To sign you in and keep your account secure.</li>
        <li>To show you papers and, for uploaders, to manage uploads.</li>
        <li>To reply when you contact support and to fix problems you report.</li>
      </ul>
      <p>We do not sell your personal information.</p>

      <h2>Who processes it</h2>
      <p>
        Your data is stored with the service providers that run MyExamHub: our database and
        hosting providers and our file storage for paper PDFs. Google and Apple handle sign-in
        under their own privacy policies.
      </p>

      <h2>How long we keep it</h2>
      <p>
        We keep your account for as long as you have one. Sessions expire automatically after a
        period of inactivity.
      </p>

      <h2>Deleting your account</h2>
      <p>
        You can delete your account at any time in the app under <strong>Me → Delete
        account</strong>. This permanently removes your account, sign-in links and sessions. If
        you signed in with Apple, we also ask Apple to revoke MyExamHub&apos;s access. Papers you
        uploaded stay in the library for other students but are no longer linked to you. You can
        also ask us to delete your data by emailing us.
      </p>

      <h2>Children</h2>
      <p>MyExamHub is intended for university students and is not directed at children under 13.</p>

      <h2>Changes</h2>
      <p>
        If we change this policy we will update the date at the top of this page.
      </p>

      <h2>Contact</h2>
      <p>
        Questions or requests: <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
      </p>
    </LegalPage>
  );
}
