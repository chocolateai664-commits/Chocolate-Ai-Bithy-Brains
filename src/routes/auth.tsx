import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Eye,
  EyeOff,
  Lock,
  Mail,
  User,
  Sparkles,
  ShieldCheck,
  KeyRound,
  ArrowRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { lovable } from "@/integrations/lovable/index";
import {
  clearAllAuthStorage,
  clearDemoSession,
  isDemoAccessToken,
  isSandboxMode,
  isSupabaseConfigured,
  supabase,
} from "@/integrations/supabase/client";
import { ensureWorkspace } from "@/lib/brains.functions";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in · Bithy Brains" },
      {
        name: "description",
        content: "Access the Bithy Brains control center for memory, knowledge and tools.",
      },
      { property: "og:title", content: "Sign in · Bithy Brains" },
      {
        property: "og:description",
        content: "Access the Bithy Brains intelligence control center.",
      },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const ensureWorkspaceFn = useServerFn(ensureWorkspace);
  const [activeTab, setActiveTab] = useState<"signin" | "signup" | "forgot">("signin");
  const [busy, setBusy] = useState(false);
  const [liveAuth, setLiveAuth] = useState(false);
  const [sandboxMode, setSandboxMode] = useState(false);

  // Sign In state
  const [signInEmail, setSignInEmail] = useState("");
  const [signInPassword, setSignInPassword] = useState("");
  const [showSignInPassword, setShowSignInPassword] = useState(false);

  // Sign Up state
  const [signUpName, setSignUpName] = useState("");
  const [signUpEmail, setSignUpEmail] = useState("");
  const [signUpPassword, setSignUpPassword] = useState("");
  const [signUpConfirmPassword, setSignUpConfirmPassword] = useState("");
  const [showSignUpPassword, setShowSignUpPassword] = useState(false);

  // Password Reset state
  const [forgotEmail, setForgotEmail] = useState("");
  const [resetSent, setResetSent] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  useEffect(() => {
    const live = isSupabaseConfigured();
    const sandbox = isSandboxMode();
    setLiveAuth(live);
    setSandboxMode(sandbox);

    let redirectedWithNotice = false;
    try {
      const notice = window.sessionStorage.getItem("bithy_auth_notice");
      if (notice) {
        setAuthNotice(notice);
        redirectedWithNotice = true;
        window.sessionStorage.removeItem("bithy_auth_notice");
      }
    } catch {
      // Ignore storage access errors.
    }

    if (!sandbox) {
      clearDemoSession();
    }

    if (redirectedWithNotice) {
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      const session = data.session;
      if (!session) return;
      if (
        !sandbox &&
        (isDemoAccessToken(session.access_token) ||
          session.user?.email === "demo.operator@bithy.ai")
      ) {
        clearAllAuthStorage();
        return;
      }
      navigate({ to: "/console", replace: true });
    });
  }, [navigate]);

  async function handleSignIn(event: React.FormEvent) {
    event.preventDefault();
    if (!signInEmail || !signInPassword) {
      toast.error("Please provide both email and password.");
      return;
    }
    setBusy(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: signInEmail.trim(),
        password: signInPassword,
      });
      if (error) {
        toast.error(error.message);
        return;
      }
      if (data.session) {
        if (liveAuth) {
          await ensureWorkspaceFn({ data: {} }).catch(() => undefined);
        }
        toast.success("Welcome back!");
        navigate({ to: "/console", replace: true });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSignUp(event: React.FormEvent) {
    event.preventDefault();
    if (!signUpEmail || !signUpPassword) {
      toast.error("Please enter email and password.");
      return;
    }
    if (signUpPassword.length < 6) {
      toast.error("Password must be at least 6 characters long.");
      return;
    }
    if (signUpPassword !== signUpConfirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: signUpEmail.trim(),
        password: signUpPassword,
        options: {
          emailRedirectTo: window.location.origin,
          data: { display_name: signUpName.trim() || undefined },
        },
      });

      if (error) {
        toast.error(error.message);
        return;
      }

      if (data.session) {
        if (liveAuth) {
          const trimmedName = signUpName.trim();
          await ensureWorkspaceFn({
            data: trimmedName ? { displayName: trimmedName } : {},
          }).catch(() => undefined);
        }
        toast.success("Account created successfully!");
        navigate({ to: "/console", replace: true });
        return;
      }

      toast.success("Account created! Check your email to confirm your account.");
      setActiveTab("signin");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleForgotPassword(event: React.FormEvent) {
    event.preventDefault();
    if (!forgotEmail) {
      toast.error("Please enter your email address.");
      return;
    }

    setBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(forgotEmail.trim(), {
        redirectTo: `${window.location.origin}/auth`,
      });

      if (error) {
        toast.error(error.message);
        return;
      }

      setResetSent(true);
      toast.success("Password reset instructions have been dispatched.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Password reset failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogleOAuth() {
    setBusy(true);
    try {
      // 1. Try Lovable platform OAuth if available
      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: window.location.origin,
      });
      if (!result.error) {
        if (result.redirected) return;
        navigate({ to: "/console", replace: true });
        return;
      }
    } catch {
      // Fall through to standard Supabase OAuth
    }

    try {
      // 2. Standard Supabase OAuth fallback
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: window.location.origin },
      });

      if (error) {
        toast.error(error.message);
        return;
      }

      if (data?.url) {
        window.location.href = data.url;
        return;
      }

      navigate({ to: "/console", replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Google sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleQuickDemoSignIn() {
    if (!sandboxMode) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: "operator@bithy.ai",
        password: "demo-password-123",
      });

      if (error) {
        toast.error(error.message);
        return;
      }

      if (data.session) {
        toast.success("Signed in as Demo Operator.");
        navigate({ to: "/console", replace: true });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Demo sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4 py-12">
      <div className="grid-backdrop pointer-events-none absolute inset-0" aria-hidden="true" />
      <div
        className="pointer-events-none absolute -top-40 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-primary/10 blur-3xl"
        aria-hidden="true"
      />

      <div className="panel relative w-full max-w-md p-6 sm:p-8">
        {/* Brand header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-signal shadow-[0_0_12px_var(--signal)]" />
            <span className="font-mono text-xs font-semibold tracking-[0.2em] text-foreground">
              BITHY BRAINS
            </span>
          </div>
          {liveAuth ? (
            <Badge
              variant="outline"
              className="border-signal/40 bg-signal/10 text-[10px] text-signal"
            >
              <ShieldCheck className="mr-1 h-3 w-3" /> Live Auth
            </Badge>
          ) : sandboxMode ? (
            <Badge
              variant="outline"
              className="border-primary/40 bg-primary/10 text-[10px] text-primary"
              title="Running in local sandbox mode with instant demo preview"
            >
              <Sparkles className="mr-1 h-3 w-3" /> Sandbox Mode
            </Badge>
          ) : null}
        </div>

        <h1 className="mt-5 text-2xl font-semibold tracking-tight text-foreground">
          {activeTab === "signin" && "Sign in to control center"}
          {activeTab === "signup" && "Create your operator account"}
          {activeTab === "forgot" && "Recover your account"}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {activeTab === "signin" && "Inspect memory, RAG knowledge, tools and model routing."}
          {activeTab === "signup" &&
            "Set up access credentials to govern Bithy agent intelligence."}
          {activeTab === "forgot" && "Enter your email to receive password reset instructions."}
        </p>

        {authNotice ? (
          <div className="mt-4 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-foreground">
            {authNotice}
          </div>
        ) : null}

        {/* Quick Demo Access banner — shown strictly in Sandbox Mode */}
        {sandboxMode && !liveAuth ? (
          <div className="mt-5 rounded-lg border border-primary/25 bg-primary/5 p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="flex items-center gap-1.5 font-mono text-xs font-medium text-foreground">
                  <Sparkles className="h-3.5 w-3.5 text-primary" /> Instant Preview Access
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Explore the console immediately without configuring credentials.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="default"
                disabled={busy}
                onClick={handleQuickDemoSignIn}
                className="shrink-0 text-xs font-medium"
              >
                Demo Sign in
              </Button>
            </div>
          </div>
        ) : null}

        {/* Google OAuth Button */}
        <Button
          type="button"
          onClick={handleGoogleOAuth}
          variant="secondary"
          disabled={busy}
          className="mt-4 flex w-full items-center justify-center gap-2"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24">
            <path
              fill="currentColor"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="currentColor"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="currentColor"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
            />
            <path
              fill="currentColor"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
            />
          </svg>
          Continue with Google
        </Button>

        <div className="my-5 flex items-center gap-3">
          <span className="h-px flex-1 bg-border" />
          <span className="label-mono text-[10px]">or use credentials</span>
          <span className="h-px flex-1 bg-border" />
        </div>

        {/* Tab Selection */}
        <Tabs
          value={activeTab}
          onValueChange={(val) => setActiveTab(val as "signin" | "signup" | "forgot")}
        >
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="signin">Sign In</TabsTrigger>
            <TabsTrigger value="signup">Register</TabsTrigger>
            <TabsTrigger value="forgot">Recover</TabsTrigger>
          </TabsList>

          {/* SIGN IN TAB */}
          <TabsContent value="signin" className="mt-4">
            <form onSubmit={handleSignIn} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="signin-email" className="label-mono text-[11px]">
                  Email Address
                </Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="signin-email"
                    type="email"
                    placeholder="operator@bithy.ai"
                    value={signInEmail}
                    onChange={(e) => setSignInEmail(e.target.value)}
                    required
                    autoComplete="email"
                    className="pl-9"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="signin-password" className="label-mono text-[11px]">
                    Password
                  </Label>
                  <button
                    type="button"
                    onClick={() => setActiveTab("forgot")}
                    className="text-xs text-primary transition-colors hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="signin-password"
                    type={showSignInPassword ? "text" : "password"}
                    placeholder="••••••••"
                    value={signInPassword}
                    onChange={(e) => setSignInPassword(e.target.value)}
                    required
                    autoComplete="current-password"
                    className="pl-9 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSignInPassword(!showSignInPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
                    title={showSignInPassword ? "Hide password" : "Show password"}
                  >
                    {showSignInPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? "Authenticating…" : "Sign In to Control Center"}
                <ArrowRight className="ml-1.5 h-4 w-4" />
              </Button>
            </form>
          </TabsContent>

          {/* SIGN UP TAB */}
          <TabsContent value="signup" className="mt-4">
            <form onSubmit={handleSignUp} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="signup-name" className="label-mono text-[11px]">
                  Display Name (Optional)
                </Label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="signup-name"
                    type="text"
                    placeholder="Alex Mercer"
                    value={signUpName}
                    onChange={(e) => setSignUpName(e.target.value)}
                    autoComplete="name"
                    className="pl-9"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="signup-email" className="label-mono text-[11px]">
                  Email Address
                </Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="signup-email"
                    type="email"
                    placeholder="alex@bithy.ai"
                    value={signUpEmail}
                    onChange={(e) => setSignUpEmail(e.target.value)}
                    required
                    autoComplete="email"
                    className="pl-9"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="signup-password" className="label-mono text-[11px]">
                  Create Password (min. 6 characters)
                </Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="signup-password"
                    type={showSignUpPassword ? "text" : "password"}
                    placeholder="••••••••"
                    value={signUpPassword}
                    onChange={(e) => setSignUpPassword(e.target.value)}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    className="pl-9 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSignUpPassword(!showSignUpPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
                    title={showSignUpPassword ? "Hide password" : "Show password"}
                  >
                    {showSignUpPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="signup-confirm" className="label-mono text-[11px]">
                  Confirm Password
                </Label>
                <div className="relative">
                  <KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="signup-confirm"
                    type={showSignUpPassword ? "text" : "password"}
                    placeholder="••••••••"
                    value={signUpConfirmPassword}
                    onChange={(e) => setSignUpConfirmPassword(e.target.value)}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    className="pl-9"
                  />
                </div>
              </div>

              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? "Registering account…" : "Create Operator Account"}
                <ArrowRight className="ml-1.5 h-4 w-4" />
              </Button>
            </form>
          </TabsContent>

          {/* FORGOT PASSWORD TAB */}
          <TabsContent value="forgot" className="mt-4">
            {resetSent ? (
              <div className="space-y-4 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-signal/15 text-signal">
                  <ShieldCheck className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-base font-medium text-foreground">Recovery email sent</h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    If an account matches{" "}
                    <span className="font-mono text-foreground">{forgotEmail}</span>, a secure
                    password reset link has been dispatched.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => {
                    setResetSent(false);
                    setActiveTab("signin");
                  }}
                >
                  Return to Sign In
                </Button>
              </div>
            ) : (
              <form onSubmit={handleForgotPassword} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="forgot-email" className="label-mono text-[11px]">
                    Registered Email Address
                  </Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="forgot-email"
                      type="email"
                      placeholder="operator@bithy.ai"
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      required
                      autoComplete="email"
                      className="pl-9"
                    />
                  </div>
                </div>

                <Button type="submit" className="w-full" disabled={busy}>
                  {busy ? "Sending link…" : "Send Reset Link"}
                  <ArrowRight className="ml-1.5 h-4 w-4" />
                </Button>

                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => setActiveTab("signin")}
                    className="text-xs text-muted-foreground transition-colors hover:text-foreground"
                  >
                    Remember your credentials?{" "}
                    <span className="text-primary hover:underline">Sign in</span>
                  </button>
                </div>
              </form>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
