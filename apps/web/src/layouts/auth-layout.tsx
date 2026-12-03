import { Suspense } from "react";
import { Outlet } from "react-router-dom";
import { AuthBoot } from "@/components/auth/auth-boot";
import { AuthShell } from "@/components/auth/auth-shell";
import AppLoading from "@/components/layout/app-loading";

export default function AuthLayout() {
  return (
    <AuthBoot>
      <AuthShell>
        <Suspense fallback={<AppLoading />}>
          <Outlet />
        </Suspense>
      </AuthShell>
    </AuthBoot>
  );
}
