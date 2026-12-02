import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import type { components } from "../../types/api";
import { api, ApiError } from "../../lib/api";
import { QUOTE_DEBOUNCE_MS } from "../../lib/config";
import { formatMoney } from "../../lib/format";
import { queryKeys } from "../../lib/queryKeys";
import { sq } from "../../lib/messages";
import { Alert } from "../../components/ui/Alert";
import { DynamicFormGenerator, type FormValues, type PublishedSchema } from "./DynamicFormGenerator";

type QuoteOut = components["schemas"]["QuoteOut"];
type SubmissionOut = components["schemas"]["SubmissionOut"];

async function fetchSchema(): Promise<PublishedSchema | null> {
  try {
    return await api<PublishedSchema>("/api/schema");
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

export function NewSubmissionPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [values, setValues] = useState<FormValues>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const debouncedValues = useDebounced(values, QUOTE_DEBOUNCE_MS);

  const schemaQuery = useQuery({
    queryKey: queryKeys.schema,
    queryFn: fetchSchema,
    retry: false,
  });
  const schema = schemaQuery.data ?? null;

  // Quote is always the server's answer for the pinned version. The client never adds prices.
  const quoteQuery = useQuery({
    queryKey: queryKeys.quote(schema?.schema_version_id ?? 0, debouncedValues),
    enabled: schema !== null && Object.keys(debouncedValues).length > 0,
    queryFn: () =>
      api<QuoteOut>("/api/quote", {
        method: "POST",
        body: JSON.stringify({
          schema_version_id: schema?.schema_version_id,
          values: debouncedValues,
        }),
      }),
    retry: false,
    placeholderData: (previous) => previous,
  });

  const submit = useMutation({
    mutationFn: (formValues: FormValues) =>
      api<SubmissionOut>("/api/submissions", {
        method: "POST",
        body: JSON.stringify({ schema_version_id: schema?.schema_version_id, values: formValues }),
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["submissions"] });
      navigate(`/submissions/${created.id}`, { replace: true });
    },
    onError: async (error) => {
      if (error instanceof ApiError && error.status === 409) {
        // The published form changed while the user was filling it in (O11).
        setSubmitError(sq.form.stale);
        await queryClient.invalidateQueries({ queryKey: queryKeys.schema });
        return;
      }
      setSubmitError(error instanceof ApiError ? error.message : sq.errors.generic);
    },
  });

  if (schemaQuery.isPending) {
    return <p className="text-sm text-text-secondary">{sq.list.loading}</p>;
  }
  if (schemaQuery.isError) {
    return <Alert>{sq.errors.generic}</Alert>;
  }
  if (schema === null) {
    return <Alert>{sq.form.noSchema}</Alert>;
  }

  const quote = quoteQuery.data;
  return (
    <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] md:items-start">
      <section aria-labelledby="new-title" className="flex flex-col gap-6">
        <h1 id="new-title" className="font-display text-2xl font-semibold text-text-primary">
          {sq.form.title}
        </h1>
        {submitError ? <Alert>{submitError}</Alert> : null}
        <DynamicFormGenerator
          schema={schema}
          onValuesChange={setValues}
          onSubmit={(formValues) => {
            setSubmitError(null);
            submit.mutate(formValues);
          }}
          submitting={submit.isPending}
          submitLabel={sq.form.submit}
        />
      </section>

      <aside
        aria-label={sq.form.quoteLabel}
        className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5 md:sticky md:top-6"
        aria-live="polite"
      >
        <p className="text-sm text-text-secondary">{sq.form.quoteLabel}</p>
        {quoteQuery.isError ? (
          <p className="text-sm text-feedback-error">{sq.form.quoteError}</p>
        ) : quote ? (
          <>
            <p className="font-display text-3xl font-semibold text-text-primary">
              {formatMoney(quote.total)}
            </p>
            <h2 className="text-sm font-medium text-text-primary">{sq.form.breakdown}</h2>
            <ul className="flex flex-col gap-2 text-sm text-text-secondary">
              {quote.breakdown.map((line, index) => (
                <li key={index} className="flex justify-between gap-4">
                  <span className="min-w-0 break-words">{line.selection}</span>
                  <span className="shrink-0 tabular-nums">{formatMoney(line.amount)}</span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-sm text-text-secondary">
            {quoteQuery.isFetching ? sq.form.quoteLoading : sq.form.quoteIdle}
          </p>
        )}
      </aside>
    </div>
  );
}
