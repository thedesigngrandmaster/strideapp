import { lazy, Suspense, useEffect } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import AppLoading from "@/components/layout/app-loading";
import AppLayout from "@/layouts/app-layout";
import AuthLayout from "@/layouts/auth-layout";
import { routeSeo } from "@/lib/seo";

const LandingPage = lazy(() => import("@/pages/landing-page"));
const DownloadPage = lazy(() => import("@/pages/download-page"));
const OfflinePage = lazy(() => import("@/pages/offline-page"));
const PrivacyPage = lazy(() => import("@/pages/privacy-page"));
const TermsPage = lazy(() => import("@/pages/terms-page"));
const LoginPage = lazy(() => import("@/pages/login-page"));
const SignupPage = lazy(() => import("@/pages/signup-page"));
const CloudAuthPage = lazy(() => import("@/pages/cloud-auth-page"));
const OnboardingPage = lazy(() => import("@/pages/onboarding-page"));
const WelcomeCoursesPage = lazy(() => import("@/pages/welcome-courses-page"));
const TodayPage = lazy(() => import("@/pages/today-page"));
const AskPage = lazy(() => import("@/pages/ask-page"));
const LibraryPage = lazy(() => import("@/pages/library-page"));
const StudyPage = lazy(() => import("@/pages/study-page"));
const QuizPage = lazy(() => import("@/pages/quiz-page"));
const ProgressPage = lazy(() => import("@/pages/progress-page"));
const SettingsPage = lazy(() => import("@/pages/settings-page"));
const NotFoundPage = lazy(() => import("@/pages/not-found-page"));

function setMeta(attribute: "name" | "property", key: string, content: string) {
  let element = document.head.querySelector<HTMLMetaElement>(
    `meta[${attribute}="${key}"]`,
  );

  if (!element) {
    element = document.createElement("meta");
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }

  element.setAttribute("content", content);
}

function RouteEffects() {
  const { pathname } = useLocation();

  useEffect(() => {
    const seo = routeSeo(pathname);
    document.title = seo.title;
    setMeta("name", "description", seo.description);
    setMeta("property", "og:title", seo.title);
    setMeta("property", "og:description", seo.description);
    setMeta("name", "twitter:title", seo.title);
    setMeta("name", "twitter:description", seo.description);
    window.scrollTo(0, 0);
  }, [pathname]);

  return null;
}

export function App() {
  return (
    <>
      <RouteEffects />
      <Suspense fallback={<AppLoading />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/download" element={<DownloadPage />} />
          <Route path="/offline" element={<OfflinePage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />

          <Route element={<AuthLayout />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
            <Route path="/auth/cloud" element={<CloudAuthPage />} />
            <Route path="/onboarding" element={<OnboardingPage />} />
            <Route path="/welcome/courses" element={<WelcomeCoursesPage />} />
          </Route>

          <Route element={<AppLayout />}>
            <Route path="/today" element={<TodayPage />} />
            <Route path="/ask" element={<AskPage />} />
            <Route path="/library" element={<LibraryPage />} />
            <Route path="/study" element={<StudyPage />} />
            <Route path="/quiz" element={<QuizPage />} />
            <Route path="/progress" element={<ProgressPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </>
  );
}
