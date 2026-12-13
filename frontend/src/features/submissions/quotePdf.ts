// One quote PDF URL contract for the admin review sheet, the client portal and tests.
export function quotePdfUrl(id: number, locale: string = "sq", inline = false): string {
  const params = new URLSearchParams();
  if (inline) params.set("inline", "1");
  params.set("locale", locale);
  return `/api/submissions/${id}/quote.pdf?${params.toString()}`;
}
