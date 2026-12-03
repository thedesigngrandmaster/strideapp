import { Suspense } from "react";
import { Outlet } from "react-router-dom";
import { AppShell } from "@/components/layout/app-shell";
import AppLoading from "@/components/layout/app-loading";

export default function AppLayout() {
  return (
    <AppShell>
      <Suspense fallback={<AppLoading />}>
        <Outlet />
      </Suspense>
    </AppShell>
  );
}
