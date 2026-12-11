import { Info } from "lucide-react";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { TextareaField } from "../../../components/ui/TextareaField";
import { useMessages } from "../../../lib/locale";

type Props = {
  text: string;
  errors: string[];
  readOnly?: boolean;
  onChange: (nextText: string) => void;
  onFormat: () => void;
  onReset: () => void;
};

export function JsonSchemaEditor({ text, errors, readOnly = false, onChange, onFormat, onReset }: Props) {
  const m = useMessages();
  const j = m.admin.form.json;
  return (
    <Card padding={5} className="gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="font-display text-lg font-semibold text-text-primary">{j.title}</h2>
          <p className="flex items-start gap-2 text-sm text-text-secondary">
            <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-text-muted" />
            <span>{j.notice}</span>
          </p>
        </div>
        {!readOnly ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" disabled={errors.length > 0} onClick={onFormat}>
              {j.format}
            </Button>
            <Button variant="secondary" size="sm" onClick={onReset}>
              {j.reset}
            </Button>
          </div>
        ) : null}
      </div>

      {errors.length > 0 ? (
        <Alert>
          <div className="flex flex-col gap-1">
            <p className="font-semibold">{j.validationTitle}</p>
            <ul className="list-disc ps-5">
              {errors.map((err, idx) => (
                <li key={idx}>{err}</li>
              ))}
            </ul>
          </div>
        </Alert>
      ) : null}

      <TextareaField
        id="draft-json-editor"
        label={j.fieldLabel}
        value={text}
        readOnly={readOnly}
        spellCheck={false}
        rows={18}
        className="min-h-80 font-mono text-xs leading-relaxed"
        onChange={(event) => onChange(event.target.value)}
        error={errors.length > 0 ? errors[0] : undefined}
      />
    </Card>
  );
}
