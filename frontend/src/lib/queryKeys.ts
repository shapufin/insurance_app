export const queryKeys = {
  me: ["me"] as const,
  schema: ["schema"] as const,
  quote: (versionId: number, values: Record<string, unknown>) =>
    ["quote", versionId, values] as const,
  submissions: (scope: "own" | "all") => ["submissions", scope] as const,
  submission: (id: number) => ["submission", id] as const,
  adminDraft: ["admin", "draft"] as const,
  adminPublished: ["admin", "published"] as const,
  adminSubmissions: (page: number) => ["admin", "submissions", page] as const,
  adminSubmission: (id: number) => ["admin", "submission", id] as const,
  adminRecent: ["admin", "recent"] as const,
  adminUsers: ["admin", "users"] as const,
  adminEmailTemplates: ["admin", "email-templates"] as const,
  adminEmailLogs: ["admin", "email-logs"] as const,
  adminLogs: ["admin", "logs"] as const,
  adminSettings: ["admin", "settings"] as const,
};
