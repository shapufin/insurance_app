import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Info } from "lucide-react";
import { Card } from "../../../components/ui/Card";
import { api } from "../../../lib/api";
import { QUOTE_DEBOUNCE_MS } from "../../../lib/config";
import { useMoney } from "../../../lib/useMoney";
import { useDebounced } from "../../../lib/useDebounced";
import { ClientLanguage, useMessages } from "../../../lib/locale";
import type { components } from "../../../types/api";
import { DynamicFormGenerator, type FormValues } from "../../portal/DynamicFormGenerator";
import { toPreviewSchema, type DraftField, type FormDesign } from "./draft";
import type { DesignTokens } from "./FormDesignManager";

type DraftQuoteOut = components["schemas"]["DraftQuoteOut"];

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
  const m = useMessages();
  const money = useMoney();
  const [submittedNotice, setSubmittedNotice] = useState<string | null>(null);
  const [values, setValues] = useState<FormValues>({});
  const p = m.admin.form.preview;
  const previewSchema = useMemo(
    () => toPreviewSchema(formKey, title, description, version, fields, design, designTokens),
    [formKey, title, description, version, fields, design, designTokens],
  );
  const schemaSignature = useMemo(() => JSON.stringify(previewSchema.fields), [previewSchema.fields]);
  const debouncedValues = useDebounced(values, QUOTE_DEBOUNCE_MS);

  useEffect(() => {
    setValues({});
  }, [schemaSignature]);

  // Real server quote against the unsaved draft: same validation and pricing as a submission.
  const quoteQuery = useQuery({
    queryKey: ["admin", "form-draft-quote", formKey, schemaSignature, debouncedValues],
    enabled: fields.length > 0,
    queryFn: () =>
      api<DraftQuoteOut>(`/api/admin/forms/${encodeURIComponent(formKey)}/draft-quote`, {
        method: "POST",
        body: JSON.stringify({ values: debouncedValues }),
      }),
    retry: false,
    placeholderData: (previous) => previous,
  });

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
              <p className="text-xs font-medium uppercase tracking-wide text-text-secondary">{p.clientView}</p>
              {submittedNotice ? (
                <div className="rounded-md border border-border-strong bg-surface-subtle p-3 text-sm text-text-primary">
                  {submittedNotice}
                </div>
              ) : null}
              <ClientLanguage>
                <DynamicFormGenerator
                  key={schemaSignature}
                  schema={previewSchema}
                  onValuesChange={(next) => setValues(next)}
                  onSubmit={() => {
                    // Local validation check only: zero submission API calls.
                    setSubmittedNotice(p.submittedLocal);
                  }}
                  submitting={false}
                  submitLabel={p.submitLabel}
                  enablePrefill={false}
                />
              </ClientLanguage>
            </div>
          </Card>

          <aside className="lg:col-span-4" aria-label={m.admin.form.quoteTitle}>
            <Card padding={5} header={{ title: m.admin.form.quoteTitle, description: m.admin.form.quoteNote }}>
              {quoteQuery.isError ? (
                <p className="text-sm text-feedback-error">{m.admin.form.quoteError}</p>
              ) : quoteQuery.data ? (
                <div className="flex flex-col gap-3">
                  <p className="font-mono text-2xl font-semibold tabular-nums text-text-primary">
                    {money(quoteQuery.data.total)}
                  </p>
                  <p aria-live="polite" className="min-h-4 text-xs text-text-secondary">
                    {quoteQuery.isFetching ? m.admin.form.quoteCalculating : ""}
                  </p>
                  {quoteQuery.data.breakdown.length > 0 ? (
                    <ul className="flex flex-col divide-y divide-border text-sm">
                      {quoteQuery.data.breakdown.map((line, index) => (
                        <li key={index} className="flex justify-between gap-3 py-2 first:pt-0 last:pb-0">
                          <span className="min-w-0 break-words text-text-secondary">{line.selection}</span>
                          <span className="shrink-0 font-mono tabular-nums text-text-primary">{money(line.amount)}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : (
                <p className="text-sm text-text-secondary">
                  {quoteQuery.isFetching ? m.admin.form.quoteCalculating : m.admin.form.quoteNote}
                </p>
              )}
            </Card>
          </aside>
        </div>
      )}
    </div>
  );
}
