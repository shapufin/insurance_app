import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "../../../lib/api";
import { sq } from "../../../lib/messages";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { SelectField } from "../../../components/ui/SelectField";
import { TextField } from "../../../components/ui/TextField";
import type { DesignTokens } from "./draft";

export type { DesignTokens } from "./draft";
export type DesignVariant = { key: string; name: string; tokens: DesignTokens; is_builtin: boolean };

const fallback: DesignTokens = { surface: "paper", accent: "blue", density: "comfortable", corners: "soft" };
const t = sq.admin.form.designBuilder;

export function FormDesignManager({
  selected,
  onSelect,
  onTokensChange,
  disabled = false,
}: {
  selected: string;
  onSelect: (key: string) => void;
  onTokensChange?: (tokens: DesignTokens) => void;
  disabled?: boolean;
}) {
  const queryClient = useQueryClient();
  const variants = useQuery({
    queryKey: ["admin", "form-designs"],
    queryFn: () => api<DesignVariant[]>("/api/admin/form-designs"),
  });
  const [key, setKey] = useState("");
  const [name, setName] = useState("");
  const [tokens, setTokens] = useState<DesignTokens>(fallback);
  const [message, setMessage] = useState<string | null>(null);
  const active = variants.data?.find((variant) => variant.key === selected);

  useEffect(() => {
    if (!active) return;
    setKey(active.is_builtin ? "" : active.key);
    setName(active.is_builtin ? "" : active.name);
    setTokens(active.tokens);
    onTokensChange?.(active.tokens);
  }, [active?.key, active?.name, active?.tokens]);

  const save = useMutation({
    mutationFn: async () => {
      const body = { name: name.trim(), tokens };
      if (active && !active.is_builtin && active.key === key.trim()) {
        return api<DesignVariant>(`/api/admin/form-designs/${encodeURIComponent(active.key)}`, {
          method: "PUT",
          body: JSON.stringify(body),
        });
      }
      return api<DesignVariant>("/api/admin/form-designs", {
        method: "POST",
        body: JSON.stringify({ ...body, key: key.trim().toLowerCase() }),
      });
    },
    onSuccess: async (variant) => {
      await queryClient.invalidateQueries({ queryKey: ["admin", "form-designs"] });
      onSelect(variant.key);
      setMessage(t.saved);
    },
    onError: (error) => setMessage(error instanceof ApiError ? error.message : t.error),
  });

  const beginNew = () => {
    onSelect("classic");
    setKey("");
    setName("");
    setTokens(fallback);
    onTokensChange?.(fallback);
    setMessage(null);
  };
  const changeToken = <K extends keyof DesignTokens>(field: K, value: DesignTokens[K]) => {
    const next = { ...tokens, [field]: value };
    setTokens(next);
    onTokensChange?.(next);
  };

  if (variants.isPending) return <p className="text-sm text-text-secondary">{sq.admin.form.loading}</p>;
  if (variants.isError) return <Alert>{t.loadError}</Alert>;

  const options = (values: readonly string[]) =>
    values.map((value) => ({ value, label: t[value as keyof typeof t] as string }));
  const choices = variants.data ?? [];
  const isEditing = !!active && !active.is_builtin && key === active.key;
  const canSave = /^[a-z][a-z0-9_-]{0,39}$/.test(key.trim().toLowerCase()) && name.trim().length > 0;

  return (
    <Card header={{ title: t.title, description: t.description }}>
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-56 flex-1">
            <SelectField
              label={sq.admin.form.metaDesign}
              value={selected}
              options={choices.map((variant) => ({
                value: variant.key,
                label: variant.is_builtin
                  ? sq.admin.form.designs[variant.key as keyof typeof sq.admin.form.designs].label
                  : variant.name,
              }))}
              placeholder={t.select}
              disabled={disabled}
              onChange={onSelect}
            />
          </div>
          <Button type="button" variant="secondary" disabled={disabled} onClick={beginNew}>{t.new}</Button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label={t.key} value={key} disabled={disabled || isEditing} hint={t.keyHelp} onChange={(event) => setKey(event.target.value)} />
          <TextField label={t.name} value={name} disabled={disabled} onChange={(event) => setName(event.target.value)} />
          <SelectField label={t.surface} value={tokens.surface} options={options(["paper", "mist", "night"])} placeholder={t.surface} disabled={disabled} onChange={(value) => changeToken("surface", value as DesignTokens["surface"])} />
          <SelectField label={t.accent} value={tokens.accent} options={options(["blue", "teal", "amber", "violet"])} placeholder={t.accent} disabled={disabled} onChange={(value) => changeToken("accent", value as DesignTokens["accent"])} />
          <SelectField label={t.density} value={tokens.density} options={options(["comfortable", "compact"])} placeholder={t.density} disabled={disabled} onChange={(value) => changeToken("density", value as DesignTokens["density"])} />
          <SelectField label={t.corners} value={tokens.corners} options={options(["soft", "square"])} placeholder={t.corners} disabled={disabled} onChange={(value) => changeToken("corners", value as DesignTokens["corners"])} />
        </div>
        <div
          className="form-design-swatch flex min-h-20 items-center border p-5 text-sm font-medium"
          data-testid="form-design-preview"
          data-form-surface={tokens.surface}
          data-form-accent={tokens.accent}
          data-form-density={tokens.density}
          data-form-corners={tokens.corners}
        >
          <span className="form-design-swatch-accent" aria-hidden="true">Aa</span>
          <span>{t.preview}: {name.trim() || active?.name || selected}</span>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" loading={save.isPending} disabled={disabled || !canSave || save.isPending} onClick={() => { setMessage(null); save.mutate(); }}>
            {save.isPending ? t.saving : t.save}
          </Button>
          {message ? <p role={save.isError ? "alert" : "status"} className="text-sm text-text-secondary">{message}</p> : null}
        </div>
      </div>
    </Card>
  );
}
