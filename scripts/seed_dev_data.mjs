#!/usr/bin/env node
/**
 * Repeatable dev data seeder using the running HTTP API only (Node 22+ built-in fetch).
 *
 * Usage:
 *   node scripts/seed_dev_data.mjs
 *
 * Optional env vars:
 *   API_URL=http://127.0.0.1:8100
 *   ADMIN_EMAIL=preview.admin@example.test
 *   ADMIN_PASSWORD=Vertet-Portal-E2E-2026
 *   POLICYHOLDER_PASSWORD=Vertet-Portal-E2E-2026
 */

const API_BASE = (process.env.API_URL ?? "http://127.0.0.1:8100").replace(/\/+$/, "");
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? "preview.admin@example.test";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? "Vertet-Portal-E2E-2026";
const POLICYHOLDER_PASSWORD = process.env.POLICYHOLDER_PASSWORD ?? "Vertet-Portal-E2E-2026";

const POLICYHOLDERS = [
  { fullName: "Arta Krasniqi", email: "arta.krasniqi@example.test", phone: "+355 69 241 8301" },
  { fullName: "Driton Hoxha", email: "driton.hoxha@example.test", phone: "+355 68 315 4720" },
  { fullName: "Elira Berisha", email: "elira.berisha@example.test", phone: "+355 69 508 1944" },
];

const DEFAULT_ALBANIAN_SCHEMA_FIELDS = [
  { label: "Emri i plotë", field_type: "text", required: true },
  { label: "Numri i telefonit", field_type: "text", required: true },
  {
    label: "Qyteti",
    field_type: "select",
    required: true,
    options: [
      { value: "tirane", label: "Tiranë", price_delta: "0.00" },
      { value: "durres", label: "Durrës", price_delta: "0.00" },
      { value: "shkoder", label: "Shkodër", price_delta: "0.00" },
      { value: "vlore", label: "Vlorë", price_delta: "0.00" },
      { value: "elbasan", label: "Elbasan", price_delta: "0.00" },
      { value: "korce", label: "Korçë", price_delta: "0.00" },
    ],
  },
  {
    label: "Paketa e sigurimit",
    field_type: "price_tier",
    required: true,
    options: [
      { value: "banesa_familjare", label: "Sigurimi i banesës familjare", price_delta: "220.00" },
      { value: "shendeti_kompania", label: "Sigurimi shëndetësor për stafin", price_delta: "350.00" },
      { value: "flota_automjeteve", label: "Sigurimi i flotës së automjeteve", price_delta: "480.00" },
      { value: "pergjegjesia_profesionale", label: "Përgjegjësia profesionale", price_delta: "520.00" },
      { value: "prona_tregtare", label: "Sigurimi i pronës tregtare", price_delta: "640.00" },
    ],
  },
  {
    label: "Franshiza",
    field_type: "select",
    required: true,
    options: [
      { value: "e_larte", label: "Franshizë e lartë (2500 EUR)", price_multiplier: "0.85" },
      { value: "standarde", label: "Franshizë standarde (1000 EUR)", price_multiplier: "1.00" },
      { value: "e_ulet", label: "Franshizë e ulët (500 EUR)", price_multiplier: "1.15" },
    ],
  },
  {
    label: "Mbulim shtesë për fatkeqësi natyrore",
    field_type: "checkbox",
    required: false,
    price_delta: "95.00",
  },
  {
    label: "Asistencë rrugore dhe emergjente 24/7",
    field_type: "checkbox",
    required: false,
    price_delta: "45.00",
  },
  { label: "Shuma e mbuluar (EUR)", field_type: "number", required: true },
  { label: "Data e fillimit", field_type: "date", required: true },
  { label: "Përshkrimi i objektit ose mjetit", field_type: "text", required: false },
];

// 12 blueprints distributed across the 3 policyholders (4 each) and 3 statuses (4 pending, 5 approved, 3 rejected).
const SUBMISSION_BLUEPRINTS = [
  {
    ownerEmail: "arta.krasniqi@example.test",
    targetStatus: "approved",
    adminNotes: "Dokumentacioni i pronës u verifikua dhe tarifa u miratua.",
    cityIndex: 0,
    tierIndex: 0,
    multiplierIndex: 0,
    checkboxFlags: [false, false],
    amount: "45000",
    startDate: "2026-12-10",
    description: "Apartament banimi në zonën e Komunës së Parisit, Tiranë, kati i katërt.",
  },
  {
    ownerEmail: "driton.hoxha@example.test",
    targetStatus: "pending",
    adminNotes: null,
    cityIndex: 1,
    tierIndex: 0,
    multiplierIndex: 1,
    checkboxFlags: [true, false],
    amount: "65000",
    startDate: "2026-12-12",
    description: "Shtëpi private dykatëshe pranë lagjes nr. 4, Durrës, me oborr të rrethuar.",
  },
  {
    ownerEmail: "elira.berisha@example.test",
    targetStatus: "approved",
    adminNotes: "Lista e punonjësve u konfirmua; polica është aktive për vitin pasardhës.",
    cityIndex: 2,
    tierIndex: 1,
    multiplierIndex: 1,
    checkboxFlags: [false, false],
    amount: "30000",
    startDate: "2026-12-15",
    description: "Paketë shëndetësore për 12 punonjës të zyrës së projektimit në Shkodër.",
  },
  {
    ownerEmail: "arta.krasniqi@example.test",
    targetStatus: "pending",
    adminNotes: null,
    cityIndex: 0,
    tierIndex: 2,
    multiplierIndex: 0,
    checkboxFlags: [false, true],
    amount: "85000",
    startDate: "2026-12-18",
    description: "Flotë prej 5 automjetesh shpërndarjeje për furnizim farmaceutik.",
  },
  {
    ownerEmail: "driton.hoxha@example.test",
    targetStatus: "approved",
    adminNotes: "Inspektimi i automjeteve kaloi pa vërejtje dhe mbulimi u miratua.",
    cityIndex: 3,
    tierIndex: 2,
    multiplierIndex: 2,
    checkboxFlags: [false, true],
    amount: "110000",
    startDate: "2026-12-20",
    description: "Flotë prej 8 automjetesh shërbimi dhe transporti turistik në Vlorë.",
  },
  {
    ownerEmail: "elira.berisha@example.test",
    targetStatus: "rejected",
    adminNotes: "Mungon licenca e vlefshme profesionale për vitin aktual; aplikoni pasi ta ngarkoni.",
    cityIndex: 4,
    tierIndex: 3,
    multiplierIndex: 1,
    checkboxFlags: [false, false],
    amount: "50000",
    startDate: "2026-12-22",
    description: "Studio arkitekture dhe konsulence inxhinierike me tre partnerë aktivë.",
  },
  {
    ownerEmail: "arta.krasniqi@example.test",
    targetStatus: "approved",
    adminNotes: "Vlerësimi i riskut për magazinën qendrore u përfundua me sukses.",
    cityIndex: 0,
    tierIndex: 4,
    multiplierIndex: 1,
    checkboxFlags: [true, false],
    amount: "240000",
    startDate: "2027-01-02",
    description: "Magazinë tregtare 620 m2 në zonën industriale Tiranë-Durrës.",
  },
  {
    ownerEmail: "driton.hoxha@example.test",
    targetStatus: "rejected",
    adminNotes: "Vlera e deklaruar e objektit tejkalon limitin standard pa raport ekspertize.",
    cityIndex: 5,
    tierIndex: 4,
    multiplierIndex: 2,
    checkboxFlags: [true, true],
    amount: "320000",
    startDate: "2027-01-05",
    description: "Kompleks tregtar me dy njësi shërbimi dhe parkim në qendër të Korçës.",
  },
  {
    ownerEmail: "elira.berisha@example.test",
    targetStatus: "pending",
    adminNotes: null,
    cityIndex: 2,
    tierIndex: 1,
    multiplierIndex: 2,
    checkboxFlags: [false, true],
    amount: "42000",
    startDate: "2027-01-08",
    description: "Mbulim shëndetësor dhe asistencë emergjente për ekipin e terrenit.",
  },
  {
    ownerEmail: "arta.krasniqi@example.test",
    targetStatus: "rejected",
    adminNotes: "Historiku i dëmeve të mëparshme kërkon rishikim manual të paketës bazë.",
    cityIndex: 1,
    tierIndex: 3,
    multiplierIndex: 0,
    checkboxFlags: [true, false],
    amount: "75000",
    startDate: "2027-01-10",
    description: "Shërbime kontabiliteti dhe auditimi financiar për biznese të mesme.",
  },
  {
    ownerEmail: "driton.hoxha@example.test",
    targetStatus: "pending",
    adminNotes: null,
    cityIndex: 3,
    tierIndex: 0,
    multiplierIndex: 2,
    checkboxFlags: [true, true],
    amount: "95000",
    startDate: "2027-01-12",
    description: "Banesë verore në bregdetin e Vlorës me sistem sigurie të instaluar.",
  },
  {
    ownerEmail: "elira.berisha@example.test",
    targetStatus: "approved",
    adminNotes: "Kontrata e pronës komerciale u miratua me franshizë të ulët.",
    cityIndex: 0,
    tierIndex: 4,
    multiplierIndex: 2,
    checkboxFlags: [false, false],
    amount: "180000",
    startDate: "2027-01-15",
    description: "Dyqan dhe qendër logjistike në bulevardin kryesor, sipërfaqe 340 m2.",
  },
];

class ApiClient {
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
    this.cookies = new Map();
  }

  saveCookies(res) {
    const rawCookies = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
    for (const raw of rawCookies) {
      const pair = raw.split(";")[0];
      const sep = pair.indexOf("=");
      if (sep > 0) {
        const name = pair.slice(0, sep).trim();
        const value = pair.slice(sep + 1).trim();
        if (value === "") {
          this.cookies.delete(name);
        } else {
          this.cookies.set(name, value);
        }
      }
    }
  }

  cookieHeader() {
    return [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
  }

  async refreshCsrf() {
    const res = await this.request("GET", "/api/auth/csrf", undefined, [200]);
    if (!this.cookies.get("csrftoken")) {
      throw new Error("GET /api/auth/csrf succeeded but no csrftoken cookie was set.");
    }
    return res;
  }

  async request(method, path, body, expectedStatuses = [200]) {
    const isMutating = !["GET", "HEAD", "OPTIONS"].includes(method.toUpperCase());
    if (isMutating && !this.cookies.get("csrftoken")) {
      await this.refreshCsrf();
    }

    const headers = {};
    const cookie = this.cookieHeader();
    if (cookie) {
      headers.Cookie = cookie;
    }
    if (isMutating) {
      headers["X-CSRFToken"] = this.cookies.get("csrftoken") ?? "";
    }
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
    }

    const res = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    this.saveCookies(res);

    const text = await res.text();
    let data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
    }

    if (!expectedStatuses.includes(res.status)) {
      throw new Error(
        `${method} ${path} failed with HTTP ${res.status} (expected ${expectedStatuses.join(", ")}): ${text}`
      );
    }

    return { status: res.status, data };
  }
}

async function loginAdmin() {
  const client = new ApiClient(API_BASE);
  await client.refreshCsrf();
  const { data: adminUser } = await client.request("POST", "/api/auth/login", {
    email: ADMIN_EMAIL,
    password: ADMIN_PASSWORD,
  });
  // Login rotates the CSRF token, so fetch a fresh token for subsequent mutating requests.
  await client.refreshCsrf();
  return { client, user: adminUser };
}

async function ensurePublishedSchema(adminClient) {
  const initial = await adminClient.request("GET", "/api/schema", undefined, [200, 404]);
  if (initial.status === 200) {
    console.log(
      `Published schema already exists (version=${initial.data.version}, schema_version_id=${initial.data.schema_version_id}, fields=${initial.data.fields.length}).`
    );
    return initial.data;
  }

  console.log("No published schema found (404). Checking draft at /api/schema/manage...");
  const draftRes = await adminClient.request("GET", "/api/schema/manage");
  if ((draftRes.data.fields ?? []).length === 0) {
    console.log("Draft is empty. Seeding Albanian insurance form fields via PUT /api/schema/manage...");
    await adminClient.request("PUT", "/api/schema/manage", {
      fields: DEFAULT_ALBANIAN_SCHEMA_FIELDS,
    });
  } else {
    console.log(`Found ${draftRes.data.fields.length} existing draft fields. Publishing existing draft...`);
  }

  const pubRes = await adminClient.request("POST", "/api/schema/manage/publish", {});
  console.log(`Published schema version ${pubRes.data.version}.`);

  const published = await adminClient.request("GET", "/api/schema");
  return published.data;
}

async function ensurePolicyholders() {
  const accounts = [];
  for (const spec of POLICYHOLDERS) {
    const client = new ApiClient(API_BASE);
    await client.refreshCsrf();
    const loginRes = await client.request(
      "POST",
      "/api/auth/login",
      { email: spec.email, password: POLICYHOLDER_PASSWORD },
      [200, 401]
    );

    let user;
    if (loginRes.status === 200) {
      user = loginRes.data;
      await client.refreshCsrf();
      console.log(`Account exists, skipped registration: ${spec.email} (id=${user.id})`);
    } else {
      const regRes = await client.request("POST", "/api/auth/register", {
        email: spec.email,
        password: POLICYHOLDER_PASSWORD,
        full_name: spec.fullName,
      });
      user = regRes.data;
      await client.refreshCsrf();
      console.log(`Registered policyholder: ${spec.email} (id=${user.id})`);
    }

    accounts.push({ ...spec, user, client });
  }
  return accounts;
}

function buildValuesFromSchema(schema, blueprint, owner, index) {
  const values = {};
  let checkboxIndex = 0;

  for (const field of schema.fields) {
    const key = field.field_key;
    const type = field.field_type;
    const options = field.options ?? [];

    if (type === "price_tier" || type === "select" || type === "radio") {
      if (options.length === 0) continue;
      const hasMultipliers = options.some((o) => o.price_multiplier != null && o.price_multiplier !== "");
      const hasNonZeroDelta = options.some(
        (o) => o.price_delta != null && o.price_delta !== "" && Number(o.price_delta) !== 0
      );

      let chosenIdx;
      if (type === "price_tier" || hasNonZeroDelta) {
        chosenIdx = blueprint.tierIndex % options.length;
      } else if (hasMultipliers) {
        chosenIdx = blueprint.multiplierIndex % options.length;
      } else if (key.includes("qytet")) {
        chosenIdx = blueprint.cityIndex % options.length;
      } else {
        chosenIdx = index % options.length;
      }
      values[key] = options[chosenIdx].value;
    } else if (type === "checkbox") {
      const flag = blueprint.checkboxFlags[checkboxIndex] ?? index % 2 === 0;
      checkboxIndex += 1;
      values[key] = Boolean(flag);
    } else if (type === "boolean") {
      values[key] = index % 2 === 0;
    } else if (type === "number") {
      values[key] = blueprint.amount;
    } else if (type === "date") {
      values[key] = blueprint.startDate;
    } else {
      // text or fallback
      if (key.includes("emri")) {
        values[key] = owner.fullName;
      } else if (key.includes("telefon")) {
        values[key] = owner.phone;
      } else {
        values[key] = blueprint.description;
      }
    }
  }

  return values;
}

function countByStatus(submissions) {
  const counts = { total: submissions.length, pending: 0, approved: 0, rejected: 0 };
  for (const s of submissions) {
    if (s.status === "pending" || s.status === "approved" || s.status === "rejected") {
      counts[s.status] += 1;
    } else {
      counts[s.status] = (counts[s.status] ?? 0) + 1;
    }
  }
  return counts;
}

async function main() {
  console.log(`Seeding dev data against ${API_BASE}...`);

  const { client: adminClient } = await loginAdmin();
  const schema = await ensurePublishedSchema(adminClient);
  const accounts = await ensurePolicyholders();
  const accountByEmail = new Map(accounts.map((a) => [a.email, a]));

  const existingRes = await adminClient.request("GET", "/api/submissions?scope=all");
  const existing = existingRes.data;
  console.log(`Existing submissions before seeding: ${existing.length}`);

  // Track existing submissions per (owner_id, status) so re-running stays idempotent.
  const existingCounts = new Map();
  for (const sub of existing) {
    const bucketKey = `${sub.owner_id}:${sub.status}`;
    existingCounts.set(bucketKey, (existingCounts.get(bucketKey) ?? 0) + 1);
  }

  // Group blueprints by (owner_id, targetStatus) to compare against existing counts.
  const remainingQuota = new Map();
  for (const bp of SUBMISSION_BLUEPRINTS) {
    const owner = accountByEmail.get(bp.ownerEmail);
    const bucketKey = `${owner.user.id}:${bp.targetStatus}`;
    remainingQuota.set(bucketKey, (remainingQuota.get(bucketKey) ?? 0) + 1);
  }

  let createdCount = 0;
  let transitionedCount = 0;

  for (let i = 0; i < SUBMISSION_BLUEPRINTS.length; i += 1) {
    const bp = SUBMISSION_BLUEPRINTS[i];
    const owner = accountByEmail.get(bp.ownerEmail);
    const bucketKey = `${owner.user.id}:${bp.targetStatus}`;
    const alreadyHave = existingCounts.get(bucketKey) ?? 0;

    if (alreadyHave > 0) {
      existingCounts.set(bucketKey, alreadyHave - 1);
      continue;
    }

    const values = buildValuesFromSchema(schema, bp, owner, i);
    const createdRes = await owner.client.request("POST", "/api/submissions", {
      schema_version_id: schema.schema_version_id,
      values,
    });
    const submission = createdRes.data;
    createdCount += 1;

    if (bp.targetStatus !== "pending") {
      await adminClient.request("PATCH", `/api/admin/submissions/${submission.id}`, {
        status: bp.targetStatus,
        admin_notes: bp.adminNotes,
      });
      transitionedCount += 1;
    }

    console.log(
      `Created ${submission.reference_code} (id=${submission.id}) for ${owner.email} -> status=${bp.targetStatus}, price=${submission.calculated_price}`
    );
  }

  console.log(`Seeding pass complete: created=${createdCount}, transitioned=${transitionedCount}.`);

  // Verify final counts as admin
  const allRes = await adminClient.request("GET", "/api/submissions?scope=all");
  const allSubmissions = allRes.data;
  const statusCounts = countByStatus(allSubmissions);
  const prices = allSubmissions.map((s) => Number(s.calculated_price)).filter((n) => !Number.isNaN(n));
  const minPrice = prices.length ? Math.min(...prices).toFixed(2) : "0.00";
  const maxPrice = prices.length ? Math.max(...prices).toFixed(2) : "0.00";

  console.log("Final counts (admin GET /api/submissions?scope=all):", JSON.stringify(statusCounts));
  console.log(`Premium range (EUR): min=${minPrice}, max=${maxPrice}, distinct=${new Set(prices).size}`);

  for (const owner of accounts) {
    const ownFromAll = allSubmissions.filter((s) => s.owner_id === owner.user.id);
    const ownSummary = countByStatus(ownFromAll);
    console.log(`Policyholder ${owner.email} (id=${owner.user.id}):`, JSON.stringify(ownSummary));
  }

  // Verify policyholder isolation via GET /api/submissions (default scope=own)
  const sampleOwner = accounts[0];
  const ownRes = await sampleOwner.client.request("GET", "/api/submissions");
  const foreignRows = ownRes.data.filter((s) => s.owner_id !== sampleOwner.user.id);
  if (foreignRows.length > 0) {
    throw new Error(
      `Isolation check failed: GET /api/submissions as ${sampleOwner.email} returned ${foreignRows.length} foreign rows.`
    );
  }
  console.log(
    `Policyholder isolation check passed: GET /api/submissions as ${sampleOwner.email} returned ${ownRes.data.length} submissions (all owner_id=${sampleOwner.user.id}).`
  );
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
