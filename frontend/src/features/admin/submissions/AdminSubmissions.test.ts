import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { ApiError } from "../../../lib/api";
import { sq } from "../../../lib/messages";
import { quotePdfUrl, SubmissionReviewTools, toSummaryState } from "./AdminSubmissions";
import { ReviewPdfCertificate } from "./ReviewPdfCertificate";

type ToolsProps = Parameters<typeof SubmissionReviewTools>[0];

function render(props: Partial<ToolsProps> = {}): string {
  const merged: ToolsProps = {
    pdfUrl: quotePdfUrl(7),
    summary: { status: "idle" },
    onSummarise: () => {},
    ...props,
  };
  return renderToStaticMarkup(createElement(SubmissionReviewTools, merged));
}

describe("submission review tools", () => {
  it("renders the summary text returned by the API", () => {
    const html = render({
      summary: { status: "success", text: "Low risk application. Two add-ons selected." },
    });

    expect(html).toContain("Low risk application. Two add-ons selected.");
    expect(html).toContain('data-testid="submission-summary"');
  });

  it("shows the error message with a fix-it hint", () => {
    const message =
      "AI model is not configured on this server. Check that the AI model is configured on the server, then try again.";
    const html = render({ summary: { status: "error", message } });

    expect(html).toContain(message);
    expect(html).toContain('role="alert"');
  });

  it("links the PDF button to the quote URL in a new tab", () => {
    const html = render();

    expect(html).toContain('href="/api/submissions/7/quote.pdf"');
    expect(html).toContain('target="_blank"');
  });

  it("marks the summarise button busy while loading", () => {
    const html = render({ summary: { status: "loading" } });

    expect(html).toContain('aria-busy="true"');
    expect(html).toContain(sq.admin.submissions.detail.reviewTools.summarising);
  });

  it("renders the review tool labels from the Albanian catalogue by default", () => {
    const html = render();
    const rt = sq.admin.submissions.detail.reviewTools;

    expect(html).toContain(`aria-label="${rt.heading}"`);
    expect(html).toContain(rt.summarise);
    expect(html).toContain(rt.pdf);
    expect(html).not.toContain("Review tools");
  });
});

describe("toSummaryState", () => {
  const rt = sq.admin.submissions.detail.reviewTools;
  const idle = { isFetching: false, isError: false, error: null, data: undefined };

  it("stays idle until a summary is requested", () => {
    expect(toSummaryState(false, { ...idle, isFetching: true }, rt)).toEqual({ status: "idle" });
  });

  it("shows loading again while a retry is in flight after an error", () => {
    const state = toSummaryState(
      true,
      { isFetching: true, isError: true, error: new ApiError(503, "Shërbimi nuk u gjet."), data: undefined },
      rt,
    );
    expect(state).toEqual({ status: "loading" });
  });

  it("shows the server message plus the fix hint on a generic failure", () => {
    const state = toSummaryState(
      true,
      { isFetching: false, isError: true, error: new ApiError(503, "Shërbimi i AI-së nuk është i disponueshëm."), data: undefined },
      rt,
    );
    expect(state.status).toBe("error");
    if (state.status === "error") {
      expect(state.message).toContain("Shërbimi i AI-së nuk është i disponueshëm.");
      expect(state.message).toContain(rt.summaryErrorFix);
    }
  });

  it("uses its own message for a 403", () => {
    const state = toSummaryState(
      true,
      { isFetching: false, isError: true, error: new ApiError(403, "Nuk lejohet."), data: undefined },
      rt,
    );
    expect(state).toEqual({ status: "error", message: rt.summaryErrorForbidden });
  });

  it("uses its own message for a 404", () => {
    const state = toSummaryState(
      true,
      { isFetching: false, isError: true, error: new ApiError(404, "Nuk u gjet."), data: undefined },
      rt,
    );
    expect(state).toEqual({ status: "error", message: rt.summaryErrorNotFound });
  });

  it("passes the summary text through on success", () => {
    const state = toSummaryState(
      true,
      { isFetching: false, isError: false, error: null, data: { submission_id: 7, summary: "OK" } },
      rt,
    );
    expect(state).toEqual({ status: "success", text: "OK" });
  });
});

describe("review PDF certificate", () => {
  it("previews the authoritative server PDF for the selected submission", () => {
    const qc = new QueryClient();
    const row: Parameters<typeof ReviewPdfCertificate>[0]["row"] = {
      id: 12,
      reference_code: "VC-TEST-012",
      form_key: "travel-cover",
      form_title: "Travel Cover",
      schema_version_id: 2,
      schema_version: 2,
      owner_id: 3,
      owner_name: "Elira Berisha",
      owner_email: "elira@example.test",
      status: "pending",
      values: { full_name: "Elira Berisha" },
      calculated_price: "240.00",
      price_breakdown: [{ kind: "base", label: "Base", selection: "Included", amount: "240.00" }],
      admin_notes: "",
      created_at: "2026-12-02T20:35:00Z",
    };

    const html = renderToStaticMarkup(
      createElement(
        QueryClientProvider,
        { client: qc },
        createElement(ReviewPdfCertificate, { row }),
      ),
    );

    expect(html).toContain('title="Pamja e ofertës PDF - VC-TEST-012"');
    expect(html).toContain('src="/api/submissions/12/quote.pdf?inline=1"');
  });
});
