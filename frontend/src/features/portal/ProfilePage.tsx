import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useBlocker } from "react-router";
import type { components } from "../../types/api";
import { api, ApiError, type UserOut } from "../../lib/api";
import { COUNTRIES } from "../../lib/countries";
import { queryKeys } from "../../lib/queryKeys";
import { sq } from "../../lib/messages";
import { useTheme } from "../../lib/theme";
import { useAuth } from "../auth/AuthProvider";
import { Alert } from "../../components/ui/Alert";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Dialog } from "../../components/ui/Dialog";
import { PageHeader } from "../../components/ui/PageHeader";
import { SelectField } from "../../components/ui/SelectField";
import { Switch } from "../../components/ui/Switch";
import { TextField } from "../../components/ui/TextField";

type ProfileIn = components["schemas"]["ProfileIn"];
type PasswordChangeIn = components["schemas"]["PasswordChangeIn"];

export function ProfilePage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [theme, toggleTheme] = useTheme();
  const [fullName, setFullName] = useState(user?.full_name ?? "");
  const [firstName, setFirstName] = useState(user?.first_name ?? "");
  const [lastName, setLastName] = useState(user?.last_name ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [country, setCountry] = useState(user?.country ?? "");
  const [syncedUserId, setSyncedUserId] = useState<number | null>(user?.id ?? null);

  useEffect(() => {
    if (user && user.id !== syncedUserId) {
      setSyncedUserId(user.id);
      setFullName(user.full_name);
      setFirstName(user.first_name);
      setLastName(user.last_name);
      setPhone(user.phone);
      setCountry(user.country);
    }
  }, [user, syncedUserId]);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const profileMutation = useMutation({
    mutationFn: (payload: ProfileIn) =>
      api<UserOut>("/api/profile", { method: "PATCH", body: JSON.stringify(payload) }),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.me, updated);
      setFullName(updated.full_name);
      setFirstName(updated.first_name);
      setLastName(updated.last_name);
      setPhone(updated.phone);
      setCountry(updated.country);
      setProfileError(null);
      setProfileMessage(sq.profile.saved);
    },
    onError: (error) => {
      setProfileMessage(null);
      setProfileError(error instanceof ApiError ? error.message : sq.profile.error);
    },
  });

  const passwordMutation = useMutation({
    mutationFn: (payload: PasswordChangeIn) =>
      api<void>("/api/auth/password", { method: "POST", body: JSON.stringify(payload) }),
    onSuccess: () => {
      setCurrentPassword("");
      setNewPassword("");
      setPasswordError(null);
      setPasswordMessage(sq.profile.password_saved);
    },
    onError: (error) => {
      setPasswordMessage(null);
      setPasswordError(error instanceof ApiError ? error.message : sq.errors.generic);
    },
  });

  const profileDirty =
    fullName.trim() !== (user?.full_name ?? "") ||
    firstName.trim() !== (user?.first_name ?? "") ||
    lastName.trim() !== (user?.last_name ?? "") ||
    phone.trim() !== (user?.phone ?? "") ||
    country.trim() !== (user?.country ?? "");
  const passwordDirty = currentPassword !== "" || newPassword !== "";
  const unsaved = profileDirty || passwordDirty;
  const blocker = useBlocker(unsaved);

  useEffect(() => {
    if (!unsaved) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [unsaved]);

  const roleLabel = user?.role === "admin" ? sq.common.role_admin : sq.common.role_user;

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-8">
      <PageHeader title={sq.profile.title} />

      <Card header={{ title: sq.profile.contact_title }}>
        <form
          className="flex flex-col gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            setProfileMessage(null);
            setProfileError(null);
            const trimmedPhone = phone.trim();
            if (trimmedPhone && !/^[+\d][\d\s().-]{5,24}$/.test(trimmedPhone)) {
              setProfileError(sq.profile.phone_invalid);
              return;
            }
            profileMutation.mutate({
              full_name: fullName.trim(),
              first_name: firstName.trim(),
              last_name: lastName.trim(),
              phone: trimmedPhone,
              country: country.trim(),
            });
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label={sq.profile.first_name}
              name="first_name"
              autoComplete="given-name"
              value={firstName}
              onChange={(event) => setFirstName(event.target.value)}
            />
            <TextField
              label={sq.profile.last_name}
              name="last_name"
              autoComplete="family-name"
              value={lastName}
              onChange={(event) => setLastName(event.target.value)}
            />
          </div>
          <TextField
            label={sq.auth.fullName}
            name="full_name"
            autoComplete="name"
            required
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label={sq.profile.phone}
              name="phone"
              type="tel"
              autoComplete="tel"
              placeholder={sq.profile.phone_placeholder}
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
            />
            <SelectField
              label={sq.profile.country}
              value={country}
              placeholder={sq.profile.country_placeholder}
              options={COUNTRIES}
              searchable
              clearable
              onChange={setCountry}
            />
          </div>
          {profileError ? <Alert>{profileError}</Alert> : null}
          {profileMessage ? (
            <p role="status" className="text-sm font-medium text-text-primary">
              {profileMessage}
            </p>
          ) : null}
          <Button type="submit" className="sm:self-end" loading={profileMutation.isPending}>
            {sq.profile.save_btn}
          </Button>
        </form>
        <dl className="grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
          <div className="min-w-0">
            <dt className="text-xs text-text-secondary">{sq.auth.email}</dt>
            <dd className="break-words text-sm text-text-primary">{user?.email}</dd>
          </div>
          <div>
            <dt className="text-xs text-text-secondary">{sq.table.role}</dt>
            <dd className="text-sm text-text-primary">{roleLabel}</dd>
          </div>
        </dl>
      </Card>

      <Card header={{ title: sq.profile.password_title }}>
        <form
          className="flex flex-col gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            setPasswordMessage(null);
            setPasswordError(null);
            passwordMutation.mutate({ current_password: currentPassword, new_password: newPassword });
          }}
        >
          <TextField
            label={sq.profile.current_password}
            type="password"
            autoComplete="current-password"
            required
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
          />
          <TextField
            label={sq.profile.new_password}
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
          />
          {passwordError ? <Alert>{passwordError}</Alert> : null}
          {passwordMessage ? (
            <p role="status" className="text-sm font-medium text-text-primary">
              {passwordMessage}
            </p>
          ) : null}
          <Button type="submit" className="sm:self-end" loading={passwordMutation.isPending}>
            {sq.profile.password_save_btn}
          </Button>
        </form>
      </Card>

      <Card>
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 id="profile-theme-label" className="text-sm font-medium text-text-primary">
              {sq.profile.dark_title}
            </h2>
            <p className="text-sm text-text-secondary">{sq.profile.dark_sub}</p>
          </div>
          <Switch aria-labelledby="profile-theme-label" checked={theme === "dark"} onCheckedChange={toggleTheme} />
        </div>
      </Card>

      <Dialog.Root
        open={blocker.state === "blocked"}
        onOpenChange={(open) => {
          if (!open && blocker.state === "blocked") blocker.reset();
        }}
      >
        <Dialog.Content>
          <Dialog.Title>{sq.profile.unsaved_leave_title}</Dialog.Title>
          <Dialog.Description>{sq.profile.unsaved_leave_body}</Dialog.Description>
          <div className="flex flex-wrap justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => blocker.reset?.()}>
              {sq.profile.unsaved_leave_stay}
            </Button>
            <Button variant="destructive" onClick={() => blocker.proceed?.()}>
              {sq.profile.unsaved_leave_confirm}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Root>
    </section>
  );
}
