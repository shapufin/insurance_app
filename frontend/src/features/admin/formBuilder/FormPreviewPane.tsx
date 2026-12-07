import { useMemo, useState } from "react";
import { Info } from "lucide-react";
import { Card } from "../../../components/ui/Card";
import { useMoney } from "../../../lib/useMoney";
import { sq } from "../../../lib/messages";
import { DynamicFormGenerator } from "../../portal/DynamicFormGenerator";
import { OPTION_TYPES, toPreviewSchema, type DraftField, type FormDesign } from "./draft";
import type { DesignTokens } from "./FormDesignManager";

type Props = {
  formKey: string;
  title: string;
  description: string;
  version: number | null;
  fields: DraftField[];
  design: FormDesign;
  designTokens: DesignTokens;
};

export function FormPreviewPane({ formKey, title, description, version, fields, design, designTokens }: Props) {
  const money = useMoney();
  const [submittedNotice, setSubmittedNotice] = useState<string | null>(null);
  const p = sq.admin.form.preview;
  const previewSchema = useMemo(
    () => toPreviewSchema(formKey, title, description, version, fields, design, designTokens),
    [formKey, title, description, version, fields, design, designTokens],
  );
  const schemaSignature = useMemo(() => JSON.stringify(previewSchema.fields), [previewSchema.fields]);
  const pricedFields = useMemo(
    () =>
      fields.filter(
        (f) =>
          f.is_active &&
          ((f.field_type === "checkbox" && f.price_delta) ||
            (OPTION_TYPES.includes(f.field_type) &&
              f.options.some((o) => o.price_delta || o.price_multiplier))),
      ),
    [fields],
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-3 rounded-md border border-border bg-surface-subtle p-4 text-sm text-text-primary">
        <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-action-primary" />
        <p>{p.banner}</p>
      </div>

      {previewSchema.fields.length === 0 ? (
        <Card padding={6}>
          <p className="text-sm text-text-secondary">{p.empty}</p>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
          <Card className="lg:col-span-8" padding={5}>
            <div className="flex flex-col gap-4">
              {submittedNotice ? (
                <div className="rounded-md border border-border-strong bg-surface-subtle p-3 text-sm text-text-primary">
                  {submittedNotice}
                </div>
              ) : null}
              <DynamicFormGenerator
                key={schemaSignature}
                schema={previewSchema}
                onValuesChange={() => {
                  // Local preview state only: zero quote API calls.
                }}
                onSubmit={() => {
                  // Local validation check only: zero submission API calls.
                  setSubmittedNotice(p.submittedLocal);
                }}
                submitting={false}
                submitLabel={p.submitLabel}
                enablePrefill={false}
              />
            </div>
          </Card>

          <aside className="lg:col-span-4" aria-label={p.pricingTitle}>
            <Card padding={5} header={{ title: p.pricingTitle, description: p.pricingNote }}>
              {pricedFields.length === 0 ? (
                <p className="text-sm text-text-secondary">{p.pricingEmpty}</p>
              ) : (
                <ul className="flex flex-col divide-y divide-border text-sm">
                  {pricedFields.map((field) => (
                    <li key={field.uid} className="flex flex-col gap-1 py-2.5 first:pt-0 last:pb-0">
                      <span className="font-medium text-text-primary">{field.label || sq.admin.form.label}</span>
                      {field.field_type === "checkbox" && field.price_delta ? (
                        <span className="font-mono text-xs tabular-nums text-text-secondary">
                          {`+${money(field.price_delta)}`}
                        </span>
                      ) : (
                        <ul className="flex flex-col gap-0.5 text-xs text-text-secondary">
                          {field.options
                            .filter((o) => o.price_delta || o.price_multiplier)
                            .map((opt, idx) => (
                              <li key={idx} className="flex justify-between gap-2">
                                <span className="min-w-0 truncate">{opt.label || opt.value}</span>
                                <span className="shrink-0 font-mono tabular-nums">
                                  {[
                                    opt.price_delta ? money(opt.price_delta) : null,
                                    opt.price_multiplier ? `${opt.price_multiplier}x` : null,
                                  ]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </span>
                              </li>
                            ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </aside>
        </div>
      )}
    </div>
  );
}
