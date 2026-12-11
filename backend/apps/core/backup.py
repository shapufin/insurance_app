"""Versioned site backup and restore service for configuration and forms migration.

Exports and restores:
- SiteSettings (including dynamic portal controls)
- EmailTemplate rows
- FormSchema + draft FormField rows + immutable SchemaVersion snapshots

Does NOT export or overwrite SMTP credentials, user accounts, or submission PII.
"""

import re
from datetime import UTC, datetime
from typing import Any

from django.db.models import Prefetch
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from ninja.errors import HttpError

from apps.accounts.models import User
from apps.audit.services import record
from apps.comms.models import EmailTemplate
from apps.forms.models import FormDesign, FormField, FormSchema, SchemaVersion
from apps.forms.services import (
    BUILTIN_DESIGN_TOKENS,
    FORM_KEY_RE,
    _normalize_form_pricing,
    _normalize_localized,
    _sqlite_or_tx,
    design_tokens_for,
    field_to_dict,
    normalize_description,
    normalize_design,
    normalize_draft_fields,
    normalize_title,
)

from .models import SiteSettings
from .schemas import (
    SETTING_FIELDS,
    validate_reference_counter_does_not_decrease,
    validate_site_settings_data,
)
from .services import get_settings

BACKUP_SCHEMA_VERSION = 1
MAX_BACKUP_BYTES = 2 * 1024 * 1024  # Stays under Django's 2.5 MB DATA_UPLOAD_MAX_MEMORY_SIZE.


def export_backup(actor: User | None = None) -> dict[str, Any]:
    """Serialize site settings, email templates, and all forms + published versions."""
    settings = get_settings()
    site_settings = {name: getattr(settings, name) for name in SETTING_FIELDS}

    templates = [
        {
            "key": tpl.key,
            "subject_template": tpl.subject_template,
            "body_template": tpl.body_template,
            "is_active": tpl.is_active,
        }
        for tpl in EmailTemplate.objects.order_by("key")
    ]

    form_designs = [
        {"key": design.key, "name": design.name, "tokens": design.tokens}
        for design in FormDesign.objects.all()
    ]
    forms: list[dict[str, Any]] = []
    schemas = FormSchema.objects.prefetch_related(
        Prefetch("fields", queryset=FormField.objects.order_by("position", "id")),
        Prefetch("versions", queryset=SchemaVersion.objects.order_by("number")),
    ).order_by("id")

    for schema in schemas:
        draft_fields = [field_to_dict(field, idx) for idx, field in enumerate(schema.fields.all())]
        versions = [
            {
                "number": ver.number,
                "title": ver.title,
                "description": ver.description,
                "design": ver.design,
                "design_tokens": ver.design_tokens or design_tokens_for(ver.design),
                "translations": ver.translations,
                "base_fee": str(ver.base_fee),
                "pricing_version": ver.pricing_version,
                "snapshot": ver.snapshot,
            }
            for ver in schema.versions.all()
        ]
        forms.append(
            {
                "key": schema.key,
                "title": schema.title,
                "description": schema.description,
                "design": schema.design,
                "design_tokens": schema.design_tokens or design_tokens_for(schema.design),
                "translations": schema.translations,
                "base_fee": str(schema.base_fee),
                "pricing_version": schema.pricing_version,
                "draft_revision": schema.draft_revision,
                "retired_at": schema.retired_at.isoformat() if schema.retired_at else None,
                "draft_fields": draft_fields,
                "versions": versions,
            }
        )

    if actor is not None:
        record(
            actor,
            "core",
            "site.backup_exported",
            {"forms_count": len(forms), "templates_count": len(templates)},
        )

    return {
        "schema_version": BACKUP_SCHEMA_VERSION,
        "exported_at": timezone.now().isoformat(),
        "site_settings": site_settings,
        "email_templates": templates,
        "form_designs": form_designs,
        "forms": forms,
    }


def _validate_designs(raw: Any) -> list[dict[str, Any]]:
    if not isinstance(raw, list):
        raise HttpError(422, "Invalid form design section in backup.")
    allowed = {
        "surface": {"paper", "mist", "night"},
        "accent": {"blue", "teal", "amber", "violet"},
        "density": {"comfortable", "compact"},
        "corners": {"soft", "square"},
    }
    seen: set[str] = set()
    result = []
    for row in raw:
        if not isinstance(row, dict):
            raise HttpError(422, "Invalid form design in backup.")
        key = str(row.get("key", "")).strip().lower()
        name = str(row.get("name", "")).strip()
        tokens = row.get("tokens")
        if not re.fullmatch(r"[a-z][a-z0-9_-]{0,39}", key) or key in seen or key in BUILTIN_DESIGN_TOKENS:
            raise HttpError(422, "Invalid or duplicate form design key in backup.")
        if not name or len(name) > 60 or not isinstance(tokens, dict) or set(tokens) != set(allowed):
            raise HttpError(422, "Invalid form design data in backup.")
        if any(tokens.get(field) not in values for field, values in allowed.items()):
            raise HttpError(422, "Unsupported form design token in backup.")
        seen.add(key)
        result.append({"key": key, "name": name, "tokens": tokens})
    return result


def _validate_templates(raw: Any) -> list[dict[str, Any]]:
    if not isinstance(raw, list):
        raise HttpError(422, "Seksioni 'email_templates' duhet të jetë një listë.")
    valid_keys = set(EmailTemplate.Key.values)
    seen: set[str] = set()
    cleaned: list[dict[str, Any]] = []
    for item in raw:
        if not isinstance(item, dict):
            raise HttpError(422, "Shabllon email-i i pavlefshëm në kopjen rezervë.")
        key = str(item.get("key", ""))
        if key not in valid_keys or key in seen:
            raise HttpError(422, f"Çelës shablloni i pavlefshëm ose i dubluar: '{key}'.")
        seen.add(key)
        subject = str(item.get("subject_template", ""))
        if len(subject) > 200:
            raise HttpError(422, f"Subjekti i shabllonit '{key}' tejkalon 200 karaktere.")
        is_active = item.get("is_active", True)
        if not isinstance(is_active, bool):
            raise HttpError(422, f"Fusha 'is_active' e shabllonit '{key}' duhet të jetë boolean.")
        cleaned.append(
            {
                "key": key,
                "subject_template": subject,
                "body_template": str(item.get("body_template", "")),
                "is_active": is_active,
            }
        )
    return cleaned


def _parse_retired_at(raw: Any) -> datetime | None:
    if raw is None or raw == "":
        return None
    if not isinstance(raw, str):
        raise HttpError(422, "Data 'retired_at' në kopjen rezervë është e pavlefshme.")
    parsed = parse_datetime(raw)
    if parsed is None:
        raise HttpError(422, "Data 'retired_at' në kopjen rezervë është e pavlefshme.")
    if timezone.is_naive(parsed):
        return timezone.make_aware(parsed, UTC)
    return parsed


def _normalize_snapshot(raw_snapshot: Any, key: str, num: int) -> list[dict[str, Any]]:
    """Validate every restored SchemaVersion snapshot via the same field normalizer."""
    if not isinstance(raw_snapshot, list):
        raise HttpError(422, f"Snapshot i pavlefshëm në versionin {num} të '{key}'.")
    normalized = normalize_draft_fields(raw_snapshot)
    for source, target in zip(raw_snapshot, normalized, strict=True):
        for name in ("config", "translations", "visibility_rule", "pricing_rule"):
            if name not in source:
                target.pop(name, None)
    for field in normalized:
        if field["price_delta"] is not None:
            field["price_delta"] = str(field["price_delta"])
    return normalized


def _validate_forms(raw: Any, bundled_designs: dict[str, dict[str, str]] | None = None) -> list[dict[str, Any]]:
    if not isinstance(raw, list):
        raise HttpError(422, "Seksioni 'forms' duhet të jetë një listë.")
    seen_keys: set[str] = set()
    cleaned: list[dict[str, Any]] = []
    for item in raw:
        if not isinstance(item, dict):
            raise HttpError(422, "Formular i pavlefshëm në kopjen rezervë.")
        key = str(item.get("key", "")).strip().lower()
        if not FORM_KEY_RE.match(key):
            raise HttpError(422, f"Çelësi i formularit '{key}' është i pavlefshëm.")
        if key in seen_keys:
            raise HttpError(422, f"Çelësi i formularit '{key}' është i dubluar në kopjen rezervë.")
        seen_keys.add(key)
        title = normalize_title(str(item.get("title", "")))
        description = normalize_description(str(item.get("description", "")))
        raw_design = item.get("design")
        if raw_design in (bundled_designs or {}):
            design = raw_design
        else:
            design = normalize_design(raw_design, fallback="classic")
        retired_at = _parse_retired_at(item.get("retired_at"))
        raw_fields = item.get("draft_fields", [])
        if not isinstance(raw_fields, list):
            raise HttpError(422, f"Fushat e formularit '{key}' duhet të jenë listë.")
        normalized_fields = normalize_draft_fields(raw_fields)
        raw_versions = item.get("versions", [])
        if not isinstance(raw_versions, list):
            raise HttpError(422, f"Versionet e formularit '{key}' duhet të jenë listë.")
        seen_nums: set[int] = set()
        versions: list[dict[str, Any]] = []
        for ver in raw_versions:
            if not isinstance(ver, dict):
                raise HttpError(422, f"Version i pavlefshëm në formularin '{key}'.")
            num = ver.get("number")
            if not isinstance(num, int) or isinstance(num, bool) or num < 1 or num in seen_nums:
                raise HttpError(422, f"Numër versioni i pavlefshëm në formularin '{key}'.")
            seen_nums.add(num)
            snapshot = _normalize_snapshot(ver.get("snapshot"), key, num)
            raw_version_design = ver.get("design", design)
            if raw_version_design in (bundled_designs or {}):
                version_design = raw_version_design
            else:
                version_design = normalize_design(raw_version_design, fallback=design)
            versions.append(
                {
                    "number": num,
                    "title": str(ver.get("title", ""))[:150],
                    "description": str(ver.get("description", "")),
                    "design": version_design,
                    "design_tokens": _validate_token_values(
                        ver.get("design_tokens"), version_design, bundled_designs
                    ),
                    "translations": _normalize_localized(ver.get("translations", {})),
                    "base_fee": str(_normalize_form_pricing(ver.get("base_fee", "0.00"), ver.get("pricing_version", 1))[0]),
                    "pricing_version": _normalize_form_pricing(ver.get("base_fee", "0.00"), ver.get("pricing_version", 1))[1],
                    "snapshot": snapshot,
                }
            )
        versions.sort(key=lambda v: v["number"])
        cleaned.append(
            {
                "key": key,
                "title": title,
                "description": description,
                "design": design,
                "design_tokens": _validate_token_values(item.get("design_tokens"), design, bundled_designs),
                "translations": _normalize_localized(item.get("translations", {})),
                "base_fee": str(_normalize_form_pricing(item.get("base_fee", "0.00"), item.get("pricing_version", 1))[0]),
                "pricing_version": _normalize_form_pricing(item.get("base_fee", "0.00"), item.get("pricing_version", 1))[1],
                "retired_at": retired_at,
                "draft_fields": normalized_fields,
                "versions": versions,
            }
        )
    return cleaned


def _validate_token_values(
    raw: Any, design: str, bundled_designs: dict[str, dict[str, str]] | None
) -> dict[str, str]:
    available_bundled_designs = bundled_designs or {}
    if raw is None:
        if design in available_bundled_designs:
            raw = available_bundled_designs[design]
        if raw is None:
            raw = design_tokens_for(design)
    allowed = {
        "surface": {"paper", "mist", "night"},
        "accent": {"blue", "teal", "amber", "violet"},
        "density": {"comfortable", "compact"},
        "corners": {"soft", "square"},
    }
    if not isinstance(raw, dict) or set(raw) != set(allowed):
        raise HttpError(422, "Invalid form design snapshot tokens in backup.")
    if any(raw.get(field) not in values for field, values in allowed.items()):
        raise HttpError(422, "Unsupported form design snapshot token in backup.")
    return dict(raw)


def restore_backup(
    bundle: Any,
    *,
    actor: User | None = None,
    dry_run: bool = False,
) -> dict[str, Any]:
    """Validate and optionally apply a backup bundle atomically under form locks."""
    if not isinstance(bundle, dict):
        raise HttpError(422, "Skedari i kopjes rezervë duhet të jetë një objekt JSON.")
    if bundle.get("schema_version") != BACKUP_SCHEMA_VERSION:
        raise HttpError(422, "Version i pambështetur i kopjes rezervë.")

    settings_data = validate_site_settings_data(bundle.get("site_settings"))
    templates_data = _validate_templates(bundle.get("email_templates", []))
    designs_data = _validate_designs(bundle.get("form_designs", []))
    bundled_designs = {item["key"]: item["tokens"] for item in designs_data}
    forms_data = _validate_forms(bundle.get("forms", []), bundled_designs)
    form_keys = [form["key"] for form in forms_data]

    with _sqlite_or_tx():
        warnings: list[str] = []
        forms_created = 0
        forms_updated = 0
        versions_added = 0

        existing_qs = FormSchema.objects.prefetch_related("versions").filter(key__in=form_keys)
        if not dry_run:
            existing_qs = existing_qs.select_for_update()
        existing_schemas = {s.key: s for s in existing_qs}

        current_settings = get_settings()
        if not dry_run:
            current_settings = SiteSettings.objects.select_for_update().get(pk=current_settings.pk)
        validate_reference_counter_does_not_decrease(current_settings.reference_next, settings_data)
        settings_updated = any(
            getattr(current_settings, name) != settings_data[name] for name in SETTING_FIELDS
        )

        for form in forms_data:
            existing = existing_schemas.get(form["key"])
            if existing is None:
                forms_created += 1
                versions_added += len(form["versions"])
            else:
                if existing.retired_at is not None:
                    warnings.append(
                        f"Formulari i arkivuar '{form['key']}' nuk u riaktivizua dhe drafti i tij nuk u ndryshua."
                    )
                else:
                    forms_updated += 1
                existing_versions = {v.number: v for v in existing.versions.all()}
                for ver in form["versions"]:
                    if ver["number"] not in existing_versions:
                        versions_added += 1
                    elif existing_versions[ver["number"]].snapshot != ver["snapshot"]:
                        warnings.append(
                            f"Versioni v{ver['number']} i formularit '{form['key']}' ekziston me përmbajtje tjetër dhe nuk u mbishkrua."
                        )

        summary = {
            "dry_run": dry_run,
            "forms_created": forms_created,
            "forms_updated": forms_updated,
            "versions_added": versions_added,
            "templates_updated": len(templates_data),
            "settings_updated": settings_updated,
            "warnings": warnings,
        }

        if dry_run:
            return summary

        for design in designs_data:
            FormDesign.objects.update_or_create(
                key=design["key"],
                defaults={"name": design["name"], "tokens": design["tokens"]},
            )

        for name in SETTING_FIELDS:
            setattr(current_settings, name, settings_data[name])
        current_settings.save()

        for tpl in templates_data:
            EmailTemplate.objects.update_or_create(
                key=tpl["key"],
                defaults={
                    "subject_template": tpl["subject_template"],
                    "body_template": tpl["body_template"],
                    "is_active": tpl["is_active"],
                },
            )

        for form in forms_data:
            schema = existing_schemas.get(form["key"])
            if schema is None:
                schema = FormSchema.objects.create(
                    key=form["key"],
                    title=form["title"],
                    description=form["description"],
                    design=form["design"],
                    design_tokens=form["design_tokens"],
                    translations=form["translations"],
                    base_fee=form["base_fee"],
                    pricing_version=form["pricing_version"],
                    retired_at=form["retired_at"],
                    draft_revision=1,
                )
            elif schema.retired_at is None:
                # Never reactivate or overwrite drafts of already-retired forms.
                schema.title = form["title"]
                schema.description = form["description"]
                schema.design = form["design"]
                schema.design_tokens = form["design_tokens"]
                schema.translations = form["translations"]
                schema.base_fee = form["base_fee"]
                schema.pricing_version = form["pricing_version"]
                if form["retired_at"] is not None:
                    schema.retired_at = form["retired_at"]
                schema.draft_revision += 1
                schema.save(
                    update_fields=[
                        "title",
                        "description",
                        "design",
                        "design_tokens",
                        "translations",
                        "base_fee",
                        "pricing_version",
                        "retired_at",
                        "draft_revision",
                        "updated_at",
                    ]
                )

            if schema.retired_at is None or form["key"] not in existing_schemas:
                schema.fields.all().delete()
                FormField.objects.bulk_create(
                    [FormField(schema=schema, **field) for field in form["draft_fields"]]
                )

            existing_nums = {v.number for v in schema.versions.all()}
            new_versions = [
                SchemaVersion(
                    schema=schema,
                    number=ver["number"],
                    title=ver["title"],
                    description=ver["description"],
                    design=ver["design"],
                    design_tokens=ver["design_tokens"],
                    translations=ver["translations"],
                    base_fee=ver["base_fee"],
                    pricing_version=ver["pricing_version"],
                    snapshot=ver["snapshot"],
                )
                for ver in form["versions"]
                if ver["number"] not in existing_nums
            ]
            if new_versions:
                SchemaVersion.objects.bulk_create(new_versions)

        if actor is not None:
            record(
                actor,
                "core",
                "site.backup_restored",
                {
                    "forms_created": forms_created,
                    "forms_updated": forms_updated,
                    "versions_added": versions_added,
                    "templates_updated": len(templates_data),
                    "settings_updated": settings_updated,
                },
            )

    return summary
