import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router";
import type { components } from "../../types/api";
import { api, ApiError } from "../../lib/api";
import { QUOTE_DEBOUNCE_MS } from "../../lib/config";
import { useMoney } from "../../lib/useMoney";
import { queryKeys } from "../../lib/queryKeys";
import { sq } from "../../lib/messages";
import { useSiteConfig } from "../../lib/useSiteConfig";
import { Alert } from "../../components/ui/Alert";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { PageHeader } from "../../components/ui/PageHeader";
import { DynamicFormGenerator, type FormValues, type PublishedSchema } from "./DynamicFormGenerator";

type QuoteOut = components["schemas"]["QuoteOut"];
type SubmissionOut = components["schemas"]["SubmissionOut"];

async function fetchFormSchema(formKey: string): Promise<PublishedSchema | null> {
  try {
    return await api<PublishedSchema>(`/api/forms/${encodeURIComponent(formKey)}`);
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
  const money = useMoney();
  const { key } = useParams();
  const formKey = key ?? "default";
  const isScoped = Boolean(key);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [values, setValues] = useState<FormValues>({});
  const [touched, setTouched] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const debouncedValues = useDebounced(values, QUOTE_DEBOUNCE_MS);

  useEffect(() => {
    setValues({});
    setTouched(false);
    setSubmitError(null);
  }, [formKey]);

  const schemaQuery = useQuery({
    queryKey: queryKeys.publishedForm(formKey),
    queryFn: () => fetchFormSchema(formKey),
    retry: false,
  });
  const schema = schemaQuery.data ?? null;

  const { data: siteConfig } = useSiteConfig();
  const submissionsPaused = siteConfig?.submissions_enabled === false;

  // Quote is always the server's answer for the selected form and pinned version.
  const quoteQuery = useQuery({
    queryKey: queryKeys.quote(formKey, schema?.schema_version_id ?? 0, debouncedValues),
    // Quote only after the user actually edits: mount-time prefill values are not a choice.
    enabled: schema !== null && touched,
    queryFn: () =>
      api<QuoteOut>("/api/quote", {
        method: "POST",
        body: JSON.stringify({
          form_key: formKey,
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
        body: JSON.stringify({
          form_key: formKey,
          schema_version_id: schema?.schema_version_id,
          values: formValues,
        }),
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["submissions"] });
      navigate(`/submissions/${created.id}`, { replace: true });
    },
    onError: async (error) => {
      if (error instanceof ApiError && error.status === 409) {
        // Either a newer published version exists or the form was retired.
        setSubmitError(error.message || sq.form.stale);
        await queryClient.invalidateQueries({ queryKey: queryKeys.publishedForm(formKey) });
        await queryClient.invalidateQueries({ queryKey: queryKeys.portalFormsRoot });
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
    return (
      <section className="flex flex-col gap-4">
        {/* A stale tab keeps the server's actual 409 reason (retired vs superseded version). */}
        <Alert>{submitError ?? (isScoped ? sq.form.retiredUnavailable : sq.form.noSchema)}</Alert>
        <div>
          <Button asChild variant="secondary" size="sm">
            <Link to="/forms">{sq.portalForms.browseAll}</Link>
          </Button>
        </div>
      </section>
    );
  }

  const quote = touched ? quoteQuery.data : undefined;
  const quoteErrorText =
    quoteQuery.error instanceof ApiError && quoteQuery.error.status === 409
      ? quoteQuery.error.message
      : sq.form.quoteError;

  return (
    <section className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        {isScoped ? (
          <Link
            to="/forms"
            className="inline-flex w-fit items-center gap-2 rounded-md text-sm font-medium text-text-secondary underline underline-offset-2 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-focus-ring"
          >
            <ArrowLeft aria-hidden="true" className="size-4 shrink-0" />
            {sq.portalForms.backToList}
          </Link>
        ) : null}
        <PageHeader
          title={isScoped ? schema.title : sq.form.title}
          description={isScoped ? schema.description || undefined : undefined}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-sm border border-border bg-surface-subtle px-2 py-1 font-mono text-xs tabular-nums text-text-secondary">
                {sq.portalForms.versionLabel(schema.version)}
              </span>
              {!isScoped ? (
                <Button asChild variant="secondary" size="sm">
                  <Link to="/forms">{sq.portalForms.browseAll}</Link>
                </Button>
              ) : null}
            </div>
          }
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <Card className="lg:col-span-8" padding={5}>
          {submitError ? <Alert>{submitError}</Alert> : null}
          <DynamicFormGenerator
            key={schema.schema_version_id}
            schema={schema}
            onValuesChange={setValues}
            onDirtyChange={setTouched}
            onSubmit={(formValues) => {
              if (submissionsPaused) {
                setSubmitError(sq.site.submissions_paused_notice);
                return;
              }
              setSubmitError(null);
              submit.mutate(formValues);
            }}
            submitting={submit.isPending}
            submitLabel={sq.form.submit}
          />
        </Card>

        <aside aria-label={sq.form.quoteLabel} className="lg:sticky lg:top-20 lg:col-span-4" aria-live="polite">
          <Card className="lg:h-auto" padding={5} header={{ title: sq.form.quoteLabel }}>
            {quoteQuery.isError ? (
              <p className="text-sm text-feedback-error">{quoteErrorText}</p>
            ) : quote ? (
              <>
                <p className="font-mono text-2xl font-semibold tabular-nums text-text-primary">{money(quote.total)}</p>
                <h2 className="text-sm font-medium text-text-primary">{sq.form.breakdown}</h2>
                <ul className="flex flex-col gap-2 text-sm text-text-secondary">
                  {quote.breakdown.map((line, index) => (
                    <li key={index} className="flex justify-between gap-4">
                      <span className="min-w-0 break-words">{line.selection}</span>
                      <span className="shrink-0 font-mono tabular-nums">{money(line.amount)}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="text-sm text-text-secondary">
                {quoteQuery.isFetching ? sq.form.quoteLoading : sq.form.quoteIdle}
              </p>
            )}
          </Card>
        </aside>
      </div>
    </section>
  );
}
