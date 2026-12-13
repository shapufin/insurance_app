import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { useBlocker } from "react-router";
import type { components } from "../../types/api";
import { api, ApiError, type UserOut } from "../../lib/api";
import { queryKeys } from "../../lib/queryKeys";
import { useMessages } from "../../lib/locale";
import { useAuth } from "../auth/AuthProvider";
import { Alert } from "../../components/ui/Alert";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Dialog } from "../../components/ui/Dialog";
import { SelectField } from "../../components/ui/SelectField";
import { TextField } from "../../components/ui/TextField";
import { COUNTRIES } from "../../lib/countries";

type ProfileIn = components["schemas"]["ProfileIn"];

function getNameParts(user?: UserOut | null) {
  const words = (user?.full_name ?? "").trim().split(/\s+/).filter(Boolean);
  return {
    firstName: user?.first_name?.trim() || words[0] || "",
    lastName: user?.last_name?.trim() || words.slice(1).join(" "),
  };
}

export function ProfilePage() {
  const m = useMessages();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const initialName = getNameParts(user);
  const [firstName, setFirstName] = useState(initialName.firstName);
  const [lastName, setLastName] = useState(initialName.lastName);
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [country, setCountry] = useState(user?.country ?? "");
  const [syncedUserId, setSyncedUserId] = useState<number | null>(user?.id ?? null);

  useEffect(() => {
    if (user && user.id !== syncedUserId) {
      setSyncedUserId(user.id);
      const name = getNameParts(user);
      setFirstName(name.firstName);
      setLastName(name.lastName);
      setPhone(user.phone);
      setCountry(user.country ?? "");
    }
  }, [user, syncedUserId]);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const profileMutation = useMutation({
    mutationFn: (payload: ProfileIn) =>
      api<UserOut>("/api/profile", { method: "PATCH", body: JSON.stringify(payload) }),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.me, updated);
      const name = getNameParts(updated);
      setFirstName(name.firstName);
      setLastName(name.lastName);
      setPhone(updated.phone);
      setCountry(updated.country ?? "");
      setProfileError(null);
      setProfileMessage(m.profile.saved);
    },
    onError: (error) => {
      setProfileMessage(null);
      setProfileError(error instanceof ApiError ? error.message : m.profile.error);
    },
  });

  const savedName = getNameParts(user);
  const profileDirty =
    firstName.trim() !== savedName.firstName ||
    lastName.trim() !== savedName.lastName ||
    phone.trim() !== (user?.phone ?? "") ||
    country !== (user?.country ?? "");
  const unsaved = profileDirty;
  const blocker = useBlocker(unsaved);

  useEffect(() => {
    if (!unsaved) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [unsaved]);

  return (
    <section aria-labelledby="profile-title" className="flex w-full max-w-2xl flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1
          id="profile-title"
          className="font-display text-2xl font-semibold tracking-tight text-text-primary"
        >
          {m.profile.title}
        </h1>
        <p className="text-sm text-text-secondary">{m.profile.subtitle}</p>
      </header>

      <Card className="shadow-none">
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            setProfileMessage(null);
            setProfileError(null);
            const trimmedPhone = phone.trim();
            if (trimmedPhone && !/^[+\d][\d\s().-]{5,24}$/.test(trimmedPhone)) {
              setProfileError(m.profile.phone_invalid);
              return;
            }
            profileMutation.mutate({
              full_name: [firstName.trim(), lastName.trim()].filter(Boolean).join(" ") || user?.full_name || "",
              first_name: firstName.trim(),
              last_name: lastName.trim(),
              phone: trimmedPhone,
              country,
            });
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label={m.profile.first_name}
              labelClassName="text-xs"
              name="first_name"
              autoComplete="given-name"
              value={firstName}
              onChange={(event) => setFirstName(event.target.value)}
            />
            <TextField
              label={m.profile.last_name}
              labelClassName="text-xs"
              name="last_name"
              autoComplete="family-name"
              value={lastName}
              onChange={(event) => setLastName(event.target.value)}
            />
            <TextField
              label={m.profile.email}
              labelClassName="text-xs"
              name="email"
              type="email"
              autoComplete="email"
              value={user?.email ?? ""}
              readOnly
            />
            <TextField
              label={m.profile.phone}
              labelClassName="text-xs"
              name="phone"
              type="tel"
              autoComplete="tel"
              placeholder={m.profile.phone_placeholder}
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
            />
            <SelectField
              label={m.profile.country}
              labelClassName="text-xs"
              value={country}
              options={COUNTRIES}
              placeholder={m.profile.country_placeholder}
              onChange={setCountry}
              searchable
            />
          </div>
          {profileError ? <Alert>{profileError}</Alert> : null}
          {profileMessage ? (
            <p role="status" className="text-sm font-medium text-text-primary">
              {profileMessage}
            </p>
          ) : null}
          <div className="flex justify-end pt-2">
            <Button type="submit" loading={profileMutation.isPending}>
              <Save aria-hidden="true" className="size-4" />
              {m.profile.save_btn}
            </Button>
          </div>
        </form>
      </Card>

      <Dialog.Root
        open={blocker.state === "blocked"}
        onOpenChange={(open) => {
          if (!open && blocker.state === "blocked") blocker.reset();
        }}
      >
        <Dialog.Content>
          <Dialog.Title>{m.profile.unsaved_leave_title}</Dialog.Title>
          <Dialog.Description>{m.profile.unsaved_leave_body}</Dialog.Description>
          <div className="flex flex-wrap justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => blocker.reset?.()}>
              {m.profile.unsaved_leave_stay}
            </Button>
            <Button variant="destructive" onClick={() => blocker.proceed?.()}>
              {m.profile.unsaved_leave_confirm}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Root>
    </section>
  );
}
