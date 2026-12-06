import { useState, type FormEvent, type ReactNode } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Navigate, useNavigate, useSearchParams } from "react-router";
import { z } from "zod";
import { Moon, Sun } from "lucide-react";
import { api, ApiError } from "../../lib/api";
import { sq } from "../../lib/messages";
import { useTheme } from "../../lib/theme";
import { Alert } from "../../components/ui/Alert";
import { BrandMark } from "../../components/ui/BrandMark";
import { Button } from "../../components/ui/Button";
import { IconButton } from "../../components/ui/IconButton";
import { TextField } from "../../components/ui/TextField";
import { useAuth } from "./AuthProvider";

const emailField = z
  .string()
  .min(1, sq.auth.required(sq.auth.email))
  .email(sq.auth.emailInvalid);

const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1, sq.auth.required(sq.auth.password)),
});

type LoginValues = z.infer<typeof loginSchema>;

function nextPath(params: URLSearchParams): string {
  const next = params.get("next");
  // Only same-site relative paths are followed (no open redirect).
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

function formError(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return sq.errors.generic;
}

function AuthHeader() {
  const [theme, toggleTheme] = useTheme();
  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex h-14 w-full max-w-(--shell-content-max) items-center justify-between px-4 sm:px-6 lg:px-8">
        <BrandMark to="/login" size="sm" />
        <IconButton
          label={theme === "dark" ? sq.common.light_mode : sq.common.dark_mode}
          icon={
            theme === "dark" ? (
              <Sun aria-hidden="true" className="size-4" />
            ) : (
              <Moon aria-hidden="true" className="size-4" />
            )
          }
          onClick={toggleTheme}
        />
      </div>
    </header>
  );
}

function FeatureBlock({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex flex-col gap-1">
      <p className="text-sm font-medium text-text-primary">{title}</p>
      <p className="text-xs text-text-secondary">{description}</p>
    </div>
  );
}

// Standalone auth page: h-14 header (brand + theme), then the 960px split card. Below lg the
// marketing panel is hidden and the card holds only the form column: title, description, Alert and fields.
function AuthLayout({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-surface-page text-text-primary">
      <AuthHeader />
      <main className="flex flex-1 items-center justify-center px-4 py-12 sm:px-6">
        <div className="w-full max-w-(--auth-max)">
          <div className="grid overflow-hidden rounded-lg border border-border bg-surface shadow-card lg:grid-cols-12">
            <div className="hidden flex-col gap-6 bg-surface-inset p-8 lg:col-span-5 lg:flex lg:p-10">
              <p className="text-xs font-semibold uppercase tracking-wider text-action-primary">
                {sq.auth.panelTagline}
              </p>
              <p className="font-display text-display font-semibold tracking-tight text-text-primary">
                {sq.auth.tagline}
              </p>
              <p className="text-sm text-text-secondary">{sq.auth.panelDescription}</p>
              <div className="mt-2 flex flex-col gap-5">
                <FeatureBlock title={sq.auth.feature1Title} description={sq.auth.feature1Desc} />
                <FeatureBlock title={sq.auth.feature2Title} description={sq.auth.feature2Desc} />
              </div>
              <p className="mt-auto border-t border-border pt-4 text-xs text-text-muted">{sq.auth.standardNote}</p>
            </div>
            <div className="flex flex-col gap-6 p-8 lg:col-span-7 lg:p-10">
              <div className="flex flex-col gap-2">
                <h1 className="text-2xl font-semibold text-text-primary">{title}</h1>
                <p className="text-sm text-text-secondary">{description}</p>
              </div>
              {children}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  if (user) return <Navigate to={nextPath(params)} replace />;

  const onSubmit = form.handleSubmit(async (values) => {
    setServerError(null);
    try {
      await login(values);
      navigate(nextPath(params), { replace: true });
    } catch (error) {
      setServerError(formError(error));
    }
  });

  const { errors, isSubmitting } = form.formState;
  return (
    <AuthLayout
      title={`${sq.auth.loginTitle} ${sq.appName}`}
      description={sq.auth.descLogin}
    >
      {serverError ? <Alert>{serverError}</Alert> : null}
      <form className="flex flex-col gap-5" onSubmit={onSubmit} noValidate>
        <TextField
          label={sq.auth.email}
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...form.register("email")}
        />
        <TextField
          label={sq.auth.password}
          type="password"
          autoComplete="current-password"
          error={errors.password?.message}
          {...form.register("password")}
        />
        <Button type="submit" loading={isSubmitting} className="w-full">
          {isSubmitting ? sq.auth.submitting : sq.auth.loginButton}
        </Button>
      </form>
      <Button href="/forgot-password" variant="ghost" className="self-start">
        {sq.auth.forgotPassword}
      </Button>
    </AuthLayout>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;
    setError(null);
    setMessage(null);
    setIsSubmitting(true);
    try {
      const result = await api<{ detail: string }>("/api/auth/password-reset/request", {
        method: "POST",
        body: JSON.stringify({ email: email.trim() }),
      });
      setMessage(result.detail || sq.auth.resetRequestSent);
    } catch (requestError) {
      setError(formError(requestError));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthLayout title={sq.auth.resetRequestTitle} description={sq.auth.resetRequestDescription}>
      {error ? <Alert>{error}</Alert> : null}
      {message ? <p role="status" className="text-sm text-text-primary">{message}</p> : null}
      <form className="flex flex-col gap-5" onSubmit={onSubmit}>
        <TextField
          label={sq.auth.email}
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <Button type="submit" loading={isSubmitting}>
          {isSubmitting ? sq.auth.submitting : sq.auth.resetRequestSubmit}
        </Button>
      </form>
      <Button href="/login" variant="ghost" className="self-start">
        {sq.auth.backToLogin}
      </Button>
    </AuthLayout>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [confirmationError, setConfirmationError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [complete, setComplete] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting || !token) return;
    setError(null);
    setConfirmationError(null);
    if (password.length < 8) {
      setError(sq.admin.screens.users.passwordMin);
      return;
    }
    if (password !== confirmation) {
      setConfirmationError(sq.auth.passwordMismatch);
      return;
    }
    setIsSubmitting(true);
    try {
      await api<{ ok: boolean }>("/api/auth/password-reset/confirm", {
        method: "POST",
        body: JSON.stringify({ token, new_password: password }),
      });
      setPassword("");
      setConfirmation("");
      setComplete(true);
    } catch (requestError) {
      setError(formError(requestError));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthLayout title={sq.auth.resetPasswordTitle} description={sq.auth.resetPasswordDescription}>
      {!token ? <Alert>{sq.auth.resetPasswordInvalid}</Alert> : null}
      {error ? <Alert>{error}</Alert> : null}
      {complete ? (
        <>
          <p role="status" className="text-sm text-text-primary">{sq.auth.resetPasswordSuccess}</p>
          <Button href="/login">{sq.auth.backToLogin}</Button>
        </>
      ) : token ? (
        <form className="flex flex-col gap-5" onSubmit={onSubmit}>
          <TextField
            label={sq.auth.newPassword}
            type="password"
            required
            autoComplete="new-password"
            minLength={8}
            hint={sq.auth.passwordMin}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <TextField
            label={sq.auth.confirmNewPassword}
            type="password"
            required
            autoComplete="new-password"
            minLength={8}
            error={confirmationError ?? undefined}
            value={confirmation}
            onChange={(event) => {
              setConfirmation(event.target.value);
              setConfirmationError(null);
            }}
          />
          <Button type="submit" loading={isSubmitting}>
            {isSubmitting ? sq.auth.submitting : sq.auth.resetPasswordSubmit}
          </Button>
        </form>
      ) : null}
      {!complete ? (
        <Button href={token ? "/forgot-password" : "/login"} variant="ghost" className="self-start">
          {token ? sq.auth.requestAnotherReset : sq.auth.backToLogin}
        </Button>
      ) : null}
    </AuthLayout>
  );
}
