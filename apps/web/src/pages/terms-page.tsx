import { FileText } from "@/components/icons";
import {
  LegalList,
  LegalPage,
  LegalSection,
} from "@/components/legal/legal-page";

const sections = [
  { id: "acceptance", title: "Acceptance of these terms" },
  { id: "service", title: "What StrideApp is" },
  { id: "accounts", title: "Accounts and security" },
  { id: "content", title: "Your content and permissions" },
  { id: "acceptable-use", title: "Acceptable use" },
  { id: "ai-limits", title: "AI answers and academic integrity" },
  { id: "third-parties", title: "Third-party services" },
  { id: "availability", title: "Availability, changes, and termination" },
  { id: "disclaimers", title: "Disclaimers" },
  { id: "liability", title: "Limitation of liability" },
  { id: "changes", title: "Changes to these terms" },
  { id: "contact", title: "Contact" },
];

export default function TermsPage() {
  return (
    <LegalPage
      eyebrow="Terms of use"
      title="The ground rules for using StrideApp."
      summary="StrideApp is a study tool, not a university, exam board, or official source. These terms explain what you can expect from the service and what we expect from you."
      updated="December 7, 2026"
      icon={FileText}
      toc={sections}
      other={{ href: "/privacy/", label: "Read the privacy policy" }}
    >
      <div className="mb-8 rounded-3xl border border-border/80 bg-card/70 p-5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-primary">
          The short version
        </p>
        <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
          Use StrideApp lawfully, keep your account secure, only upload material you have the right
          to use, and verify important answers against the cited source. StrideApp is provided as a
          free personal MVP, so features and availability can change.
        </p>
      </div>

      <div className="space-y-7">
        <LegalSection id="acceptance" title="1. Acceptance of these terms">
          <p>
            By accessing or using StrideApp, you agree to these Terms of Use. If you do not agree,
            do not use the service. If you use StrideApp on behalf of an organisation, you confirm
            that you have authority to accept these terms for that organisation.
          </p>
          <p>
            You must be old enough to enter a binding contract in your jurisdiction. If you are
            under 18, use StrideApp only with the involvement of a parent or guardian.
          </p>
        </LegalSection>

        <LegalSection id="service" title="2. What StrideApp is">
          <p>
            StrideApp is an independent, offline-first study companion. It helps you index study
            material, ask questions grounded in that material, generate quizzes and flashcards, and
            plan your study time. It is not affiliated with, endorsed by, or acting on behalf of your
            university or any examination body.
          </p>
          <p>
            The service is currently offered as a free personal MVP. We may add, change, limit, or
            remove features at any time. Optional cloud features depend on third-party services and
            may not be available in every build or region.
          </p>
        </LegalSection>

        <LegalSection id="accounts" title="3. Accounts and security">
          <LegalList
            items={[
              "Your Stride Cloud account is stored on the server, with an offline copy in your browser. You are responsible for keeping your device, browser profile, and password secure.",
              "A Stride Cloud account is optional. If you create one, you are responsible for activity under that account and for keeping your sign-in credentials private.",
              "Do not share your account in a way that lets others access material they are not entitled to see.",
              "Tell us promptly if you believe your account or connected Google Drive has been compromised.",
            ]}
          />
        </LegalSection>

        <LegalSection id="content" title="4. Your content and permissions">
          <p>
            You keep ownership of the notes, documents, questions, answers, and other material you
            add to StrideApp. You give StrideApp a limited licence to process, store, index, display,
            and sync that material only as needed to provide the service to you.
          </p>
          <p>You confirm that you have the rights needed to upload or connect your material. Do not upload:</p>
          <LegalList
            items={[
              "Material you do not own or have permission to use, including copyrighted textbooks or paywalled notes you are not allowed to share.",
              "Illegal content, malware, or material that violates another person's privacy or intellectual-property rights.",
              "Sensitive personal data about another person without their consent.",
            ]}
          />
          <p>
            Google Drive access is read-only. StrideApp extracts text for indexing and does not keep
            the original Drive file. You can disconnect Drive from Settings or from your Google
            account permissions page.
          </p>
        </LegalSection>

        <LegalSection id="acceptable-use" title="5. Acceptable use">
          <p>You agree not to:</p>
          <LegalList
            items={[
              "Use StrideApp to break the law, infringe rights, or violate your university's academic-integrity rules.",
              "Attempt to access another person's account, library, Drive files, or data.",
              "Bypass access controls, probe the service for vulnerabilities without permission, or interfere with its operation.",
              "Scrape, overload, reverse engineer, or resell the service except where the law expressly allows it.",
              "Upload malicious code or use the service to harass, threaten, or deceive others.",
              "Present AI-generated output as an official answer from your university, lecturer, or examination body.",
            ]}
          />
          <p>
            We may suspend or terminate access if we reasonably believe you have violated these
            terms, created a security risk, or exposed us or another person to legal liability.
          </p>
        </LegalSection>

        <LegalSection id="ai-limits" title="6. AI answers and academic integrity">
          <p>
            StrideApp is designed to answer only from passages it retrieves from your indexed
            material, and to show the page or source it used. That reduces guessing, but it does not
            guarantee that the material is correct, complete, current, or correctly transcribed.
          </p>
          <LegalList
            items={[
              "Retrieval, OCR, parsing, and AI generation can miss context, misread handwriting, or produce an incorrect summary.",
              "A citation shows where text came from; it does not prove that the text is accurate or that it answers your exact question.",
              "Verify important answers against the original source and your course materials before relying on them.",
              "StrideApp does not provide legal, medical, financial, or other professional advice.",
              "You remain responsible for following your institution's rules on AI assistance and for the work you submit.",
            ]}
          />
        </LegalSection>

        <LegalSection id="third-parties" title="7. Third-party services">
          <p>
            StrideApp can connect to services such as Google Drive, hosting providers, n8n
            automation, AI or OCR providers, and YouTube. Those services have their own terms and
            privacy policies. We do not control their availability, content, or data practices.
          </p>
          <p>
            Some features require API keys, network access, or a self-hosted service. If a provider
            is unavailable or a key is missing, that feature may be disabled while the rest of the
            local app continues to work.
          </p>
        </LegalSection>

        <LegalSection id="availability" title="8. Availability, changes, and termination">
          <p>
            StrideApp is provided on an “as available” basis. We do not promise uninterrupted or
            error-free operation, and we may take the service offline for maintenance, security, or
            changes.
          </p>
          <p>
            Local data can be lost if you clear browser storage, use private browsing, change
            devices, or uninstall the app. Export a backup from Settings if you need a copy. Cloud
            data may also be lost if a provider fails or a storage limit is reached.
          </p>
          <p>
            You may stop using StrideApp at any time. You can clear local data from Settings. To
            request deletion of a cloud account, use the contact method below.
          </p>
        </LegalSection>

        <LegalSection id="disclaimers" title="9. Disclaimers">
          <p>
            To the maximum extent permitted by law, StrideApp is provided without warranties of any
            kind, whether express, implied, or statutory, including warranties of merchantability,
            fitness for a particular purpose, accuracy, and non-infringement.
          </p>
          <p>
            Nothing in these terms excludes or limits any right or remedy that cannot lawfully be
            excluded or limited, including mandatory consumer-protection rights.
          </p>
        </LegalSection>

        <LegalSection id="liability" title="10. Limitation of liability">
          <p>
            To the maximum extent permitted by law, StrideApp and its operator will not be liable for
            indirect, incidental, special, consequential, or punitive damages, or for lost data,
            lost profits, lost opportunities, or academic outcomes arising from your use of the
            service.
          </p>
          <p>
            To the maximum extent permitted by law, the total liability of StrideApp and its operator
            for all claims relating to the service will not exceed the greater of: the amount you
            paid for the service in the 12 months before the claim, or the minimum amount required by
            applicable law. Because the current service is free, that amount may be zero.
          </p>
        </LegalSection>

        <LegalSection id="changes" title="11. Changes to these terms">
          <p>
            We may update these terms as the product changes. The “Last updated” date at the top of
            this page shows the current version. For material changes, we will make a reasonable
            effort to provide notice in the app or in the project repository.
          </p>
          <p>
            Continued use after the effective date means you accept the updated terms. If you do not
            agree, stop using StrideApp and delete your local data.
          </p>
        </LegalSection>

        <LegalSection id="contact" title="12. Contact">
          <p>
            Questions about these terms can be raised through the project&apos;s GitHub issues page.
            If you are using a hosted instance operated by someone else, that operator is responsible
            for its own terms and contact details.
          </p>
        </LegalSection>
      </div>
    </LegalPage>
  );
}
