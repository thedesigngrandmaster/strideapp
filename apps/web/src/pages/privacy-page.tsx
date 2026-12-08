import { ShieldCheck } from "@/components/icons";
import {
  LegalList,
  LegalPage,
  LegalSection,
} from "@/components/legal/legal-page";

const sections = [
  { id: "overview", title: "Overview" },
  { id: "local-data", title: "Data stored on your device" },
  { id: "cloud-account", title: "Optional cloud account" },
  { id: "google-drive", title: "Google Drive" },
  { id: "ocr-ai", title: "OCR, AI, and study material" },
  { id: "automation", title: "n8n and other integrations" },
  { id: "cookies", title: "Cookies and local storage" },
  { id: "logs", title: "Server logs" },
  { id: "retention", title: "Retention and deletion" },
  { id: "security", title: "Security" },
  { id: "rights", title: "Your rights and choices" },
  { id: "children", title: "Children and younger students" },
  { id: "transfers", title: "International processing" },
  { id: "changes", title: "Changes to this policy" },
  { id: "contact", title: "Contact" },
];

export default function PrivacyPage() {
  return (
    <LegalPage
      eyebrow="Privacy policy"
      title="Your study data, explained plainly."
      summary="StrideApp keeps an offline copy in your browser and syncs your account through Stride Cloud. This policy explains what is stored where and the choices you have."
      updated="December 7, 2026"
      icon={ShieldCheck}
      toc={sections}
      other={{ href: "/terms/", label: "Read the terms of use" }}
    >
      <div className="mb-8 rounded-3xl border border-border/80 bg-card/70 p-5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-primary">
          The short version
        </p>
        <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
          Your library, answers, quizzes, and progress are cached in this browser and sync through
          Stride Cloud when you sign in. Drive access is read-only. Local OCR and local answers do
          not need a provider. If you enable cloud AI, Drive indexing, or n8n, the data needed for
          that feature is processed by the relevant service. You can export or clear local data
          from Settings.
        </p>
      </div>

      <div className="space-y-7">
        <LegalSection id="overview" title="1. Overview">
          <p>
            This policy describes the current StrideApp build. The person or team operating the
            StrideApp instance you use is responsible for that instance. For the public project,
            privacy questions can be raised through the project&apos;s GitHub issues page.
          </p>
          <p>
            StrideApp has two broad modes. In <strong className="text-foreground">local mode</strong>,
            your study data stays in IndexedDB in your browser. In{" "}
            <strong className="text-foreground">cloud mode</strong>, Stride Cloud and third-party
            services keep your account and library in sync across devices.
          </p>
          <p>
            This build does not include advertising trackers, and the project does not sell personal
            data. If you use a modified or hosted instance, check that operator&apos;s policy.
          </p>
        </LegalSection>

        <LegalSection id="local-data" title="2. Data stored on your device">
          <p>The browser stores an offline copy of the following in IndexedDB:</p>
          <LegalList
            items={[
              "Profile details you provide, such as your name, university, level, faculty, department, course of study, email addresses, and study preferences.",
              "A salted password hash for offline sign-in to your cached account, plus your courses and timetable.",
              "Document metadata, extracted text chunks, page numbers, and headings for your indexed material.",
              "Answers, citations, quizzes, questions, attempts, topic mastery, study paths, XP, streaks, and agent memory.",
              "Temporary chat attachments, reading sessions, sync outbox items, and app settings.",
            ]}
          />
          <p>
            The browser also stores a small sign-in flag in localStorage so the app knows you have
            an offline copy on this device. If you use the optional browser-only Drive fallback, the
            short-lived Google access token is kept in sessionStorage and is cleared when the tab or
            session ends.
          </p>
          <p>
            Local data remains on your device until you clear it from Settings, clear your browser
            storage, or uninstall the app. It is not automatically uploaded just because the app is
            open.
          </p>
        </LegalSection>

        <LegalSection id="cloud-account" title="3. Optional cloud account">
          <p>
            If you create a Stride Cloud account or connect Google, the Stride Cloud API stores account
            and service data needed to provide cloud features. This can include:
          </p>
          <LegalList
            items={[
              "Your account identifier, name, email address, and authentication details.",
              "Hashed session tokens and, where applicable, a salted password hash.",
              "Encrypted Google OAuth tokens and Drive connection status.",
              "Document metadata, extracted text chunks, page numbers, headings, and indexing status.",
              "Saved answers, quizzes, attempts, progress snapshots, orchestration jobs, sync events, and callback receipts.",
            ]}
          />
          <p>
            A cloud session uses an HttpOnly cookie named <code className="rounded bg-muted px-1 py-0.5 text-[11px] text-foreground">stride_session</code>.
            The cookie is used to keep you signed in and is not readable by page JavaScript. You can
            sign out at any time, which clears the session cookie.
          </p>
          <p>
            After you have signed in once, the offline study experience continues to work without a
            network connection. Server sync resumes when you reconnect.
          </p>
        </LegalSection>

        <LegalSection id="google-drive" title="4. Google Drive">
          <p>
            StrideApp requests read-only access to Google Drive. It does not ask for permission to
            edit, delete, or create Drive files. OAuth tokens are stored encrypted by the API when
            you use server-side Drive sync.
          </p>
          <p>
            StrideApp&apos;s use of information received from Google APIs adheres to the{" "}
            <a
              href="https://developers.google.com/terms/api-services-user-data-policy"
              target="_blank"
              rel="noreferrer"
              className="font-medium text-primary hover:underline"
            >
              Google API Services User Data Policy
            </a>
            , including the Limited Use requirements. StrideApp does not sell Drive data or use it
            for advertising. StrideApp itself does not use Drive data to develop, improve, or train
            generalized AI models; third-party AI providers are governed by their own terms. If you
            explicitly enable an AI workflow, the passages needed for that request may be sent to
            the provider as described below.
          </p>
          <LegalList
            items={[
              "The API lists the folder or files you choose and downloads them temporarily for text extraction.",
              "The original binary is deleted after extraction. The durable store keeps extracted text, page numbers, headings, and metadata.",
              "Google Docs are exported as text so they can be indexed.",
              "A pasted folder link alone does not grant access to a private folder; OAuth is still required.",
              "You can disconnect Drive in Settings or revoke StrideApp's access from your Google account permissions page.",
            ]}
          />
        </LegalSection>

        <LegalSection id="ocr-ai" title="5. OCR, AI, and study material">
          <p>
            By default, OCR runs on your device with tesseract.js, and answers are composed locally
            from your indexed passages. In that mode, your question and material do not need to leave
            the device.
          </p>
          <p>
            If you enable cloud AI, server answers, cloud OCR, or an n8n AI workflow, the data needed
            for that request may be sent to the configured provider. That can include your question,
            retrieved passages, document text, page metadata, and a request identifier.
          </p>
          <LegalList
            items={[
              "We do not control how a third-party AI or OCR provider stores, retains, or uses data. Review that provider's terms and privacy policy before enabling it.",
              "Do not submit passwords, financial details, health information, or other sensitive personal data to an AI or OCR feature.",
              "AI output can be wrong. The citation shows the source passage, but you should verify important answers yourself.",
              "If you use a self-hosted model or n8n instance, its operator controls the data sent to it.",
            ]}
          />
        </LegalSection>

        <LegalSection id="automation" title="6. n8n and other integrations">
          <p>
            n8n is an optional automation layer for schedules, reminders, external API calls, and
            multi-step workflows. StrideApp sends n8n a signed work request and receives a signed
            callback. A user session cookie is never sent to n8n.
          </p>
          <p>
            Depending on the workflow, n8n may process study data such as a user identifier,
            timetable, weak topics, question context, or retrieved passages. The Stride Cloud API keeps the
            durable job and sync records. If you enable YouTube recommendations, the search query may
            be sent to the YouTube API. If you enable email notifications, the relevant address and
            message content are sent to the email provider.
          </p>
        </LegalSection>

        <LegalSection id="cookies" title="7. Cookies and local storage">
          <p>StrideApp uses a small number of storage mechanisms:</p>
          <LegalList
            items={[
              "stride_session (cookie): essential sign-in cookie for cloud accounts. HttpOnly, SameSite-protected, and Secure when the API is served over HTTPS. It expires after the session lifetime configured by the operator, currently up to 30 days.",
              "strideapp.session.v1 (localStorage): a local sign-in flag for the offline copy of your account on this device.",
              "stride-install-dismissed (localStorage): remembers whether you dismissed the install prompt.",
              "Notification preference keys (localStorage): remember which gentle reminders you have already shown.",
              "Drive access token (sessionStorage): used only by the optional browser-only Drive fallback and cleared when the session ends.",
            ]}
          />
          <p>
            The current build does not use advertising cookies or third-party analytics scripts.
            Clearing site data in your browser removes local storage and IndexedDB for this origin.
          </p>
        </LegalSection>

        <LegalSection id="logs" title="8. Server logs">
          <p>
            If you use Stride Cloud or a hosted instance, the server may record technical request
            information such as IP address, user agent, request path, status code, timing, and a
            request identifier. These logs are used for security, debugging, and reliability.
          </p>
          <p>
            StrideApp is designed not to log document text, passwords, session tokens, OAuth tokens,
            or API keys. A hosting provider may keep its own access logs under its policy.
          </p>
        </LegalSection>

        <LegalSection id="retention" title="9. Retention and deletion">
          <LegalList
            items={[
              "Local data stays on your device until you clear the library or all local data in Settings, or clear browser storage.",
              "Cloud account data stays until you request deletion or the operator removes it. Some records may be kept for a limited period for security, legal, or backup purposes.",
              "Orchestration callback receipts and sync events may be retained to prevent duplicate processing and to keep devices consistent.",
              "Server logs and provider records are retained according to the host or provider's policy.",
            ]}
          />
          <p>
            To delete local data, open Settings and use the clear options. Export a backup first if
            you want to keep a copy. To request deletion of a cloud account, contact the operator
            through the project&apos;s GitHub issues page or the contact address shown on your hosted
            instance.
          </p>
        </LegalSection>

        <LegalSection id="security" title="10. Security">
          <p>
            StrideApp uses HTTPS in production, HttpOnly session cookies, salted password hashing,
            encrypted Google OAuth tokens, signed n8n requests and callbacks, and access controls
            around server data. No system is completely secure.
          </p>
          <p>
            Protect your device and password, keep your browser updated, and sign out on shared
            devices. If you discover a security issue, report it privately to the operator or through
            the project&apos;s GitHub security contact rather than posting exploit details publicly.
          </p>
        </LegalSection>

        <LegalSection id="rights" title="11. Your rights and choices">
          <p>
            Depending on where you live, you may have rights to access, correct, export, delete, or
            restrict the processing of your personal data, or to object to certain processing. You
            may also have the right to complain to a data-protection authority.
          </p>
          <LegalList
            items={[
              "Use Settings to export a local backup, clear your library, or clear all local data.",
              "Disconnect Google Drive in Settings or revoke access from your Google account.",
              "Sign out to clear the cloud session cookie.",
              "Contact the operator to request access to, or deletion of, cloud account data.",
            ]}
          />
          <p>
            Because local data lives on your device, the operator may not be able to access or delete
            it for you. Clearing browser storage is the most direct way to remove it.
          </p>
        </LegalSection>

        <LegalSection id="children" title="12. Children and younger students">
          <p>
            StrideApp is a study tool for university and college students. It is not directed to
            children under 13, or under the minimum age of digital consent in your jurisdiction. If
            you are under 18, use StrideApp with the involvement of a parent or guardian.
          </p>
          <p>
            If you believe a child has provided personal data without appropriate consent, contact
            the operator so it can be reviewed and removed.
          </p>
        </LegalSection>

        <LegalSection id="transfers" title="13. International processing">
          <p>
            Your data may be processed in a country other than your own when you use cloud features
            or third-party providers. Those providers may store data in different regions. Where
            required, the operator should use appropriate safeguards for international transfers.
          </p>
        </LegalSection>

        <LegalSection id="changes" title="14. Changes to this policy">
          <p>
            We may update this policy as the product or its integrations change. The “Last updated”
            date at the top of this page shows the current version. For material changes, we will
            make a reasonable effort to provide notice in the app or project repository.
          </p>
          <p>
            Continued use after the effective date means the updated policy applies. If you do not
            agree, stop using the service and clear your local data.
          </p>
        </LegalSection>

        <LegalSection id="contact" title="15. Contact">
          <p>
            Privacy questions and deletion requests can be raised through the project&apos;s GitHub
            issues page. If you use a hosted instance operated by someone else, use that
            operator&apos;s contact details; they control that instance&apos;s data practices.
          </p>
        </LegalSection>
      </div>
    </LegalPage>
  );
}
