import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import {
  clearAllAuthStorage,
  clearDemoSession,
  isDemoAccessToken,
  isSandboxMode,
  supabase,
} from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const sandbox = isSandboxMode();
    if (!sandbox) {
      clearDemoSession();
    }

    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData.session?.access_token;
    if (!sandbox && isDemoAccessToken(accessToken)) {
      clearAllAuthStorage();
      throw redirect({ to: "/auth" });
    }

    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      if (!sandbox) clearDemoSession();
      throw redirect({ to: "/auth" });
    }
    if (!sandbox && data.user.email === "demo.operator@bithy.ai") {
      clearAllAuthStorage();
      throw redirect({ to: "/auth" });
    }
    return { user: data.user };
  },
  component: () => <Outlet />,
});
