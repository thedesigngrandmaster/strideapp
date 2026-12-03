import { AppBoot } from "@/components/providers/app-boot";
import { AuthGate } from "@/components/auth/auth-gate";
import { MobileNav } from "@/components/layout/mobile-nav";
import { OfflineBanner } from "@/components/pwa/offline-banner";
import { Sidebar } from "@/components/layout/sidebar";
import { TopBar } from "@/components/layout/top-bar";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <AppBoot>
      <div className="min-h-dvh bg-background">
        <Sidebar />
        <div className="lg:pl-[252px]">
          <TopBar />
          <OfflineBanner />
          <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-5 sm:px-6 sm:pt-7 lg:px-8 lg:pb-12">
            <AuthGate>{children}</AuthGate>
          </main>
        </div>
        <MobileNav />
      </div>
    </AppBoot>
  );
}
