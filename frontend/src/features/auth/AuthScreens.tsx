import { useState, type ReactNode } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router";
import { z } from "zod";
import { ApiError } from "../../lib/api";
import { sq } from "../../lib/messages";
import { Alert } from "../../components/ui/Alert";
import { BrandMark } from "../../components/ui/BrandMark";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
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

const registerSchema = z.object({
  fullName: z.string().trim().min(1, sq.auth.required(sq.auth.fullName)),
  email: emailField,
  password: z.string().min(1, sq.auth.required(sq.auth.password)),
});

type LoginValues = z.infer<typeof loginSchema>;
type RegisterValues = z.infer<typeof registerSchema>;

function nextPath(params: URLSearchParams): string {
  const next = params.get("next");
  // Only same-site relative paths are followed (no open redirect).
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

function formError(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return sq.errors.generic;
}

// Two columns from 1024 px: the brand and value line beside the form card. Below that, one card under the brand.
function AuthLayout({ title, children, footer }: { title: string; children: ReactNode; footer: ReactNode }) {
  return (
    <div className="grid min-h-dvh bg-surface-page text-text-primary lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <aside className="hidden flex-col justify-between gap-12 border-r border-border bg-surface p-12 lg:flex">
        <BrandMark />
        <p className="max-w-md font-display text-3xl font-semibold tracking-tight text-text-primary">{sq.auth.tagline}</p>
      </aside>
      <main className="flex flex-col justify-center gap-8 px-4 py-12 sm:px-6">
        <div className="mx-auto flex w-full max-w-md flex-col gap-8">
          <div className="lg:hidden">
            <BrandMark />
          </div>
          <Card footer={footer}>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-text-primary">{title}</h1>
            {children}
          </Card>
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
      footer={
        <p className="text-sm text-text-secondary">
          <Link className="font-medium text-text-primary underline underline-offset-4" to="/register">
            {sq.auth.registerLink}
          </Link>
        </p>
      }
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
    </AuthLayout>
  );
}

export function RegisterPage() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: "", email: "", password: "" },
  });

  if (user) return <Navigate to="/" replace />;

  const onSubmit = form.handleSubmit(async (values) => {
    setServerError(null);
    try {
      await register(values);
      navigate("/", { replace: true });
    } catch (error) {
      setServerError(formError(error));
    }
  });

  const { errors, isSubmitting } = form.formState;
  return (
    <AuthLayout
      title={sq.auth.registerTitle}
      footer={
        <p className="text-sm text-text-secondary">
          <Link className="font-medium text-text-primary underline underline-offset-4" to="/login">
            {sq.auth.loginLink}
          </Link>
        </p>
      }
    >
      {serverError ? <Alert>{serverError}</Alert> : null}
      <form className="flex flex-col gap-5" onSubmit={onSubmit} noValidate>
        <TextField
          label={sq.auth.fullName}
          autoComplete="name"
          error={errors.fullName?.message}
          {...form.register("fullName")}
        />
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
          autoComplete="new-password"
          error={errors.password?.message}
          hint={sq.auth.passwordHint}
          {...form.register("password")}
        />
        <Button type="submit" loading={isSubmitting} className="w-full">
          {isSubmitting ? sq.auth.submitting : sq.auth.registerButton}
        </Button>
      </form>
    </AuthLayout>
  );
}
