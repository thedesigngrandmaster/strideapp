
import { Toaster } from "sonner";
import { ServiceWorkerManager } from "@/components/pwa/service-worker-manager";
import { ThemeSync } from "@/components/theme-sync";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ServiceWorkerManager />
      <ThemeSync />
      {children}
      <Toaster
        position="bottom-right"
        toastOptions={{
          style: {
            borderRadius: "18px",
            border: "1px solid var(--border)",
            background: "var(--card)",
            color: "var(--card-foreground)",
            fontFamily: "var(--font-onest)",
          },
        }}
      />
    </>
  );
}
