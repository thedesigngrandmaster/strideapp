
import { Toaster } from "sonner";
import { ServiceWorkerManager } from "@/components/pwa/service-worker-manager";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ServiceWorkerManager />
      {children}
      <Toaster
        position="bottom-right"
        toastOptions={{
          style: {
            borderRadius: "18px",
            border: "1px solid #E6DFD7",
            background: "#FFFFFF",
            color: "#241C26",
            fontFamily: "var(--font-onest)",
          },
        }}
      />
    </>
  );
}
