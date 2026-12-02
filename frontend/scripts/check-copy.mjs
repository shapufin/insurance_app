// P0 copy-alignment gate (PLAN.md G6). Loads src/lib/messages.ts, evaluates the `sq`
// catalogue, and checks every "Recommended value" row of SETUP/ui-refactor/03-screen-specs.md
// section 4. Prints each missing value and a final `missing: <n>` line; exit 1 when n > 0.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(here, "..", "src", "lib", "messages.ts"), "utf8");

// messages.ts is TypeScript; the only annotations are function parameter types.
const js = source
  .replace(/export const sq =/, "const sq =")
  .replace(/: (string|number|boolean)(?=[,)])/g, "");
const sq = new Function(`${js}; return sq;`)();

const get = (path) => path.split(".").reduce((o, k) => (o == null ? o : o[k]), sq);

// [key path, expected value]. Function values are checked by calling them with probes.
const EXPECTED = [
  ["nav.submissions", "Aplikimet e mia"],
  ["nav.newSubmission", "Aplikim i ri"],
  ["nav.logout", "Dilni"],
  ["nav.main", "Hapësira e punës"],
  ["auth.tagline", "Pranimi i aplikimeve, ofertimi dinamik dhe mbikëqyrja në kohë reale."],
  ["auth.loginTitle", "Hyrje në"],
  ["auth.registerTitle", "Regjistrimi i llogarisë së të siguruarit"],
  ["auth.email", "Adresa e email-it"],
  ["auth.fullName", "Emri i plotë"],
  ["auth.loginButton", "Hyr në llogari"],
  ["auth.registerButton", "Krijo llogarinë e të siguruarit"],
  ["auth.loginLink", "Hyrje"],
  ["auth.registerLink", "Regjistrim klienti"],
  ["auth.emailInvalid", "Shkruani një adresë të vlefshme email-i."],
  ["auth.passwordHint", "Të paktën 6 karaktere"],
  ["auth.submitting", "Duke përpunuar..."],
  ["list.title", "Aplikimet e mia"],
  ["list.empty", "Nuk u gjet asnjë aplikim"],
  ["list.emptyHint", "Ndryshoni filtrin e kërkimit ose dorëzoni një aplikim të ri sigurimi."],
  ["list.emptyAction", "Fillo aplikimin e parë"],
  ["list.columns.price", "Primi"],
  ["list.columns.created", "Dorëzuar më"],
  ["form.title", "Aplikim i ri për policë sigurimi"],
  ["form.noSchema", "Nuk ka fusha aktive të përcaktuara në formularin aktual."],
  ["form.quoteLabel", "Llogaritja e ofertës në kohë reale"],
  ["form.quoteIdle", "Zgjidhni opsionet me çmim për të parë ndarjen e detajuar të primit."],
  ["form.numberInvalid", "Shkruani një vlerë numerike të vlefshme."],
  ["form.breakdown", "Ndarja e llogaritjes së primit"],
  ["form.submit", "Dorëzo aplikimin e sigurimit"],
  ["form.submitting", "Duke dorëzuar..."],
  ["form.selectPlaceholder", "Zgjidhni një opsion"],
  ["detail.values", "Të dhënat e dorëzuara"],
  ["status.pending", "Në shqyrtim"],
  ["admin.nav.dashboard", "Analitika"],
  ["admin.nav.form", "Dizajneri i formularit"],
  ["admin.nav.submissions", "Aplikimet dhe PDF"],
  ["admin.nav.users", "Lista e përdoruesve"],
  ["admin.nav.emails", "Email-et dhe shabllonet"],
  ["admin.nav.logs", "SMTP dhe regjistrat"],
  ["admin.nav.settings", "Faqja dhe identiteti"],
  ["admin.nav.portal", "Portali i të siguruarit"],
  ["admin.screens.dashboard.title", "Analitika e operacioneve"],
  ["admin.screens.dashboard.subtitle", "Vëllimi i portofolit në kohë reale, radha e shqyrtimit dhe gjendja e njoftimeve me email."],
  ["admin.screens.dashboard.viewAll", "Të gjitha aplikimet"],
  ["admin.screens.dashboard.empty", "Të gjitha aplikimet e dorëzuara janë shqyrtuar."],
  ["admin.screens.users.title", "Lista e përdoruesve"],
  ["admin.screens.users.subtitle", "Regjistroni të siguruar ose administratorë të rinj, përditësoni profilet e kontaktit ose fshini llogari."],
  ["admin.screens.users.columns.name", "Llogaria"],
  ["admin.screens.users.columns.action", "Veprimet"],
  ["admin.screens.users.roles.user", "I siguruar"],
  ["admin.screens.emails.title", "Verifikimi i email-eve dhe shabllonet"],
  ["admin.screens.emails.subtitle", "Verifikoni njoftimet e dërguara te klientët e administratorët dhe ndryshoni shabllonet dinamike të lidhura me fushat e formularit."],
  ["admin.screens.emails.templates", "Shabllonet dinamike"],
  ["admin.screens.emails.logs", "Verifikimi i dërgimeve"],
  ["admin.screens.emails.statusSent", "Dërguar përmes SMTP"],
  ["admin.screens.emails.statusCaptured", "Regjistruar lokalisht"],
  ["admin.screens.emails.columns.sent", "Data dhe ora"],
  ["admin.screens.emails.emptyLogs", "Asnjë regjistër email-i nuk përputhet me filtrin aktual."],
  ["admin.screens.logs.title", "SMTP dhe regjistrat e sistemit"],
  ["admin.screens.logs.subtitle", "Konfiguroni kredencialet dalëse të serverit SMTP dhe ndiqni regjistrat e veprimeve të sistemit në kohë reale."],
  ["admin.screens.logs.columns.when", "Data dhe ora"],
  ["admin.screens.logs.empty", "Asnjë hyrje regjistri nuk përputhet me filtrin aktual."],
  ["admin.screens.settings.title", "Faqja dhe identiteti"],
  ["admin.screens.settings.subtitle", "Përshtatni emrin e portalit, mesazhin hyrës, monedhën dhe nënshkrimin e dokumenteve PDF. Ndryshimet zbatohen menjëherë për të gjithë përdoruesit."],
  ["admin.screens.settings.groups.identity", "Identiteti dhe marka e navigimit"],
  ["admin.screens.settings.groups.copy", "Teksti i faqes së hyrjes"],
  ["admin.screens.settings.groups.contact", "Monedha dhe numërtimi i policave"],
  ["admin.screens.settings.fields.site_name", "Emri i faqes / Kompanisë"],
  ["admin.screens.settings.fields.site_tagline", "Nëntitulli / Departamenti"],
  ["admin.screens.settings.fields.portal_headline", "Titulli kryesor mirëseardhës"],
  ["admin.screens.settings.fields.portal_description", "Përshkrimi i portalit"],
  ["admin.screens.settings.fields.support_email", "Email-i i mbështetjes"],
  ["admin.screens.settings.fields.currency_code", "Monedha e shfaqjes"],
  ["admin.screens.settings.fields.reference_prefix", "Prefiksi i kodit të referencës"],
  ["admin.screens.settings.fields.footer_note", "Nënshkrimi në fund të PDF"],
  ["admin.screens.settings.save", "Ruaj cilësimet e faqes"],
  ["admin.screens.settings.saved", "Cilësimet e faqes u ruajtën dhe u sinkronizuan në kohë reale."],
  ["admin.form.title", "Dizajneri i formularit"],
  ["admin.form.label", "Titulli i pyetjes"],
  ["admin.form.fieldType", "Lloji i fushës"],
  ["admin.form.priceDelta", "Çmimi shtesë kur zgjidhet"],
  ["admin.form.options", "Zgjedhjet dhe çmimet"],
  ["admin.form.optionLabel", "Emërtimi i zgjedhjes"],
  ["admin.form.optionPrice", "Çmimi"],
  ["admin.form.addOption", "Shto zgjedhje"],
  ["admin.form.publish", "Publiko drejtpërdrejt"],
  ["admin.form.confirmAction", "Publiko ndryshimet"],
  ["admin.form.typeNames.text", "Tekst i shkurtër"],
  ["admin.form.typeNames.number", "Vlerë numerike"],
  ["admin.form.typeNames.date", "Zgjedhës date"],
  ["admin.form.typeNames.checkbox", "Kuti zgjedhjeje shtesë"],
  ["admin.form.typeNames.select", "Menu rënëse (Dropdown)"],
  ["admin.form.typeNames.radio", "Zgjedhje e shumëfishtë"],
  ["admin.form.typeNames.price_tier", "Paketa shërbimi me çmim"],
  ["admin.form.typeNames.textarea", "Paragraf / Shënime"],
  ["admin.submissions.title", "Aplikimet dhe raportet"],
  ["admin.submissions.subtitle", "Shqyrtoni aplikimet e të siguruarve, vendosni statusin dhe eksportoni raporte PDF ose CSV."],
  ["admin.submissions.empty", "Asnjë aplikim nuk përputhet me filtrin aktual."],
  ["admin.submissions.columns.price", "Primi"],
  ["admin.submissions.columns.created", "Dorëzuar më"],
  ["admin.submissions.detail.values", "Të dhënat e dorëzuara"],
  ["admin.submissions.detail.breakdown", "Ndarja e llogaritjes së primit"],
  ["admin.submissions.detail.notes", "Shënimet e vlerësimit"],
  ["admin.submissions.detail.included", "E përfshirë"],
];

// Function-valued entries: [path, probe args, expected output].
const EXPECTED_FN = [
  ["auth.required", ["Test"], "Test është fushë e detyrueshme."],
  ["form.submitted", ["VC-1", "25.00 EUR"], "Aplikimi VC-1 u dorëzua (25.00 EUR)."],
];

const missing = [];
for (const [path, expected] of EXPECTED) {
  const actual = get(path);
  if (actual !== expected) missing.push(`${path}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}
for (const [path, args, expected] of EXPECTED_FN) {
  const fn = get(path);
  const actual = typeof fn === "function" ? fn(...args) : fn;
  if (actual !== expected) missing.push(`${path}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

for (const m of missing) console.log(`missing ${m}`);
console.log(`missing: ${missing.length}`);
process.exit(missing.length ? 1 : 0);
