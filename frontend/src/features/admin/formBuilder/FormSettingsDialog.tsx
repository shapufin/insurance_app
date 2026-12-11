import { Settings2, X } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { IconButton } from "../../../components/ui/IconButton";
import { TextField } from "../../../components/ui/TextField";
import { TextareaField } from "../../../components/ui/TextareaField";
import { useMessages } from "../../../lib/locale";
import { FormDesignManager } from "./FormDesignManager";
import type { FormMetaDraft } from "./draft";

type Props = {
  meta: FormMetaDraft;
  disabled: boolean;
  titleError: string | undefined;
  onChange: (patch: Partial<FormMetaDraft>) => void;
};

// Title, description and design live here so the canvas leads the page. They are saved with the
// draft but are not part of the field undo history, and the dialog says so.
export function FormSettingsDialog({ meta, disabled, titleError, onChange }: Props) {
  const m = useMessages();
  const f = m.admin.form;

  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <Button variant="ghost" size="sm" className="gap-2">
          <Settings2 aria-hidden="true" className="size-4" />
          {f.formSettings}
        </Button>
      </Dialog.Trigger>
      <Dialog.Content size="panel">
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-border px-5 py-4">
          <div className="flex min-w-0 flex-col gap-1">
            <Dialog.Title>{f.formSettings}</Dialog.Title>
            <Dialog.Description className="text-xs">{f.settingsNote}</Dialog.Description>
          </div>
          <Dialog.Close asChild>
            <IconButton label={m.common.close} icon={<X aria-hidden="true" className="size-4" />} />
          </Dialog.Close>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
          <TextField
            label={f.metaTitle}
            value={meta.title}
            disabled={disabled}
            maxLength={150}
            onChange={(event) => onChange({ title: event.target.value })}
            error={titleError}
          />
          <TextField
            label={f.metaTitleSq}
            value={meta.translations?.sq?.title ?? meta.title}
            disabled={disabled}
            maxLength={150}
            onChange={(event) => onChange({ translations: { ...(meta.translations ?? {}), sq: { ...(meta.translations?.sq ?? {}), title: event.target.value } } })}
          />
          <TextField
            label={f.metaTitleEn}
            value={meta.translations?.en?.title ?? meta.title}
            disabled={disabled}
            maxLength={150}
            onChange={(event) => onChange({ translations: { ...(meta.translations ?? {}), en: { ...(meta.translations?.en ?? {}), title: event.target.value } } })}
          />
          <TextareaField
            label={f.metaDescription}
            value={meta.description}
            disabled={disabled}
            maxLength={500}
            rows={2}
            className="min-h-control"
            onChange={(event) => onChange({ description: event.target.value })}
          />
          <TextareaField
            label={f.metaDescriptionSq}
            value={meta.translations?.sq?.description ?? meta.description}
            disabled={disabled}
            maxLength={500}
            rows={2}
            onChange={(event) => onChange({ translations: { ...(meta.translations ?? {}), sq: { ...(meta.translations?.sq ?? {}), description: event.target.value } } })}
          />
          <TextareaField
            label={f.metaDescriptionEn}
            value={meta.translations?.en?.description ?? meta.description}
            disabled={disabled}
            maxLength={500}
            rows={2}
            onChange={(event) => onChange({ translations: { ...(meta.translations ?? {}), en: { ...(meta.translations?.en ?? {}), description: event.target.value } } })}
          />
          <TextField
            label={f.baseFee}
            type="text"
            inputMode="decimal"
            value={meta.base_fee ?? "0.00"}
            disabled={disabled}
            onChange={(event) => onChange({ base_fee: event.target.value, pricing_version: 2 })}
          />
          <FormDesignManager
            selected={meta.design}
            tokens={meta.design_tokens}
            onSelect={(design) => onChange({ design })}
            onTokensChange={(design_tokens) => onChange({ design_tokens })}
            disabled={disabled}
          />
        </div>
        <div className="flex shrink-0 justify-end border-t border-border px-5 py-3">
          <Dialog.Close asChild>
            <Button>{f.settingsDone}</Button>
          </Dialog.Close>
        </div>
      </Dialog.Content>
    </Dialog.Root>
  );
}
