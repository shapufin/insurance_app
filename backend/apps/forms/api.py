from datetime import datetime
from decimal import Decimal
from typing import Literal

from django.db import IntegrityError
from django.db.models import (
    Count,
    DateTimeField,
    DecimalField,
    Exists,
    IntegerField,
    JSONField,
    OuterRef,
    Q,
    Subquery,
)
from django.db.models.functions import Coalesce
from django.http import HttpRequest
from ninja import Query, Router, Schema, Status
from ninja.errors import HttpError
from pydantic import ConfigDict, Field

from apps.accounts.access import enforce_csrf
from apps.audit.services import record

from .access import can_manage_schema, can_read_published
from .models import FormDesign, FormField, FormSchema, SchemaVersion
from .services import (
    BUILTIN_DESIGN_TOKENS,
    DEFAULT_SCHEMA_KEY,
    MAX_DRAFT_PAYLOAD_BYTES,
    clone_form,
    create_form,
    delete_draft_form,
    design_tokens_for,
    form_status,
    get_default_schema,
    get_schema_by_key,
    latest_version,
    publish,
    retire_form,
    save_draft,
    update_form_metadata,
)

router = Router(tags=["forms"])


class OptionIn(Schema):
    value: str
    label: str
    price_delta: str | None = None
    price_multiplier: str | None = None
    rate_per_day: str | None = None
    duration_days: int | None = None


class DesignTokensIn(Schema):
    model_config = ConfigDict(extra="forbid")

    surface: Literal["paper", "mist", "night"]
    accent: Literal["blue", "teal", "amber", "violet"]
    density: Literal["comfortable", "compact"]
    corners: Literal["soft", "square"]


class FormDesignCreateIn(Schema):
    model_config = ConfigDict(extra="forbid")

    key: str = Field(pattern=r"^[a-z][a-z0-9_-]{0,39}$")
    name: str = Field(min_length=1, max_length=60)
    tokens: DesignTokensIn


class FormDesignUpdateIn(Schema):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=60)
    tokens: DesignTokensIn


class FormDesignOut(Schema):
    key: str
    name: str
    tokens: dict[str, str]
    is_builtin: bool


class StrictOptionIn(Schema):
    model_config = ConfigDict(extra="forbid")

    value: str
    label: str
    price_delta: str | None = None
    price_multiplier: str | None = None
    rate_per_day: str | None = None
    duration_days: int | None = None


class FieldOut(Schema):
    field_key: str
    label: str
    field_type: str
    required: bool
    position: int
    row_key: str = ""
    col_span: int = 12
    price_delta: str | None = None
    options: list[OptionIn] = Field(default_factory=list)
    config: dict = Field(default_factory=dict)
    translations: dict = Field(default_factory=dict)
    visibility_rule: dict | None = None
    pricing_rule: dict | None = None


class PublishedOut(Schema):
    form_key: str
    title: str
    description: str
    version: int
    design: str = "classic"
    design_tokens: dict[str, str] = Field(default_factory=dict)
    translations: dict = Field(default_factory=dict)
    base_fee: str = "0.00"
    pricing_version: int = 1
    # The id quote and submit must send back (O11). Not the display number.
    schema_version_id: int
    fields: list[FieldOut]


class DraftFieldOut(Schema):
    id: int
    label: str
    field_key: str
    field_type: str
    required: bool
    position: int
    is_active: bool
    row_key: str = ""
    col_span: int = 12
    price_delta: str | None = None
    options: list[OptionIn] = Field(default_factory=list)
    config: dict = Field(default_factory=dict)
    translations: dict = Field(default_factory=dict)
    visibility_rule: dict | None = None
    pricing_rule: dict | None = None


class DraftOut(Schema):
    key: str
    title: str
    description: str
    design: str = "classic"
    design_tokens: dict[str, str] = Field(default_factory=dict)
    translations: dict = Field(default_factory=dict)
    base_fee: str = "0.00"
    pricing_version: int = 1
    is_retired: bool
    draft_revision: int
    latest_version: int | None
    fields: list[DraftFieldOut]


class DraftFieldIn(Schema):
    id: int | None = None
    field_key: str | None = None
    label: str
    # Validated in services so an unknown type is a 400, not a schema 422.
    field_type: str = Field(min_length=1, max_length=20)
    required: bool = False
    is_active: bool = True
    row_key: str = ""
    col_span: int = 12
    price_delta: str | None = None
    options: list[OptionIn] = Field(default_factory=list)


class DraftIn(Schema):
    fields: list[DraftFieldIn]
    draft_revision: int | None = None


class PublishOut(Schema):
    version: int


class FormMetaPatchIn(Schema):
    model_config = ConfigDict(extra="forbid")

    draft_revision: int
    title: str | None = None
    description: str | None = None
    design: str | None = None
    design_tokens: DesignTokensIn | None = None
    translations: dict | None = None
    base_fee: str | None = None
    pricing_version: int | None = None


class FormDraftFieldIn(Schema):
    model_config = ConfigDict(extra="forbid")

    id: int | None = None
    field_key: str | None = None
    label: str
    # Validated in services so an unknown type is a 400, not a schema 422.
    field_type: str = Field(min_length=1, max_length=20)
    required: bool = False
    is_active: bool = True
    row_key: str = ""
    col_span: int = 12
    price_delta: str | None = None
    options: list[StrictOptionIn] = Field(default_factory=list)
    config: dict = Field(default_factory=dict)
    translations: dict = Field(default_factory=dict)
    visibility_rule: dict | None = None
    pricing_rule: dict | None = None


class FormCreateIn(Schema):
    model_config = ConfigDict(extra="forbid")

    title: str
    key: str | None = None
    description: str = ""
    design: str = "classic"
    design_tokens: DesignTokensIn | None = None
    fields: list[FormDraftFieldIn] = Field(default_factory=list)
    translations: dict = Field(default_factory=dict)
    base_fee: str = "0.00"
    pricing_version: int = 1


class FormDraftSaveIn(Schema):
    model_config = ConfigDict(extra="forbid")

    draft_revision: int
    title: str | None = None
    description: str | None = None
    design: str | None = None
    design_tokens: DesignTokensIn | None = None
    fields: list[FormDraftFieldIn]
    translations: dict | None = None
    base_fee: str | None = None
    pricing_version: int | None = None


class FormPublishIn(Schema):
    model_config = ConfigDict(extra="forbid")

    draft_revision: int
    expected_latest_version: int | None


class FormPublishOut(Schema):
    key: str
    version: int
    schema_version_id: int
    draft_revision: int


class FormRetireIn(Schema):
    model_config = ConfigDict(extra="forbid")

    draft_revision: int | None = None


class AdminFormSummaryOut(Schema):
    key: str
    title: str
    description: str
    design: str = "classic"
    status: Literal["draft", "published", "retired"]
    is_retired: bool
    draft_revision: int
    latest_version: int | None
    latest_version_id: int | None
    field_count: int
    version_count: int
    created_at: datetime
    updated_at: datetime
    retired_at: datetime | None


class AdminFormPageOut(Schema):
    items: list[AdminFormSummaryOut]
    total_count: int
    has_more: bool


class AdminFormDetailOut(Schema):
    key: str
    title: str
    description: str
    design: str = "classic"
    design_tokens: dict[str, str] = Field(default_factory=dict)
    translations: dict = Field(default_factory=dict)
    base_fee: str = "0.00"
    pricing_version: int = 1
    published_design_tokens: dict[str, str] = Field(default_factory=dict)
    status: Literal["draft", "published", "retired"]
    is_retired: bool
    retired_at: datetime | None
    draft_revision: int
    latest_version: int | None
    latest_version_id: int | None
    created_at: datetime
    updated_at: datetime
    fields: list[DraftFieldOut]
    published_fields: list[FieldOut]


class PublishedFormSummaryOut(Schema):
    key: str
    title: str
    description: str
    translations: dict = Field(default_factory=dict)
    latest_version: int
    schema_version_id: int
    published_at: datetime
    base_fee: str = "0.00"
    field_count: int = 0


class PublishedFormPageOut(Schema):
    items: list[PublishedFormSummaryOut]
    total_count: int
    has_more: bool


def _check_payload_size(request: HttpRequest) -> None:
    if len(request.body) > MAX_DRAFT_PAYLOAD_BYTES:
        raise HttpError(422, "Ngarkesa e skemës tejkalon kufirin e lejuar prej 512 KB.")


def _published_fields(version: SchemaVersion) -> list[FieldOut]:
    return [
        FieldOut(
            field_key=f["field_key"],
            label=f["label"],
            field_type=f["field_type"],
            required=f["required"],
            position=f["position"],
            row_key=f.get("row_key", ""),
            col_span=f.get("col_span", 12),
            price_delta=f.get("price_delta"),
            options=[OptionIn(**o) for o in f.get("options", [])],
            config=f.get("config", {}),
            translations=f.get("translations", {}),
            visibility_rule=f.get("visibility_rule"),
            pricing_rule=f.get("pricing_rule"),
        )
        for f in version.snapshot
        if f.get("is_active", True)
    ]


def _published_out(schema: FormSchema, version: SchemaVersion) -> PublishedOut:
    return PublishedOut(
        form_key=schema.key,
        title=version.title or schema.title,
        description=version.description if version.title else schema.description,
        version=version.number,
        design=version.design or "classic",
        design_tokens=version.design_tokens or design_tokens_for(version.design or "classic"),
        translations=version.translations,
        base_fee=str(version.base_fee),
        pricing_version=version.pricing_version,
        schema_version_id=version.pk,
        fields=_published_fields(version),
    )


def _draft_field_out(field: FormField) -> DraftFieldOut:
    return DraftFieldOut(
        id=field.pk,
        label=field.label,
        field_key=field.field_key,
        field_type=field.field_type,
        required=field.required,
        position=field.position,
        is_active=field.is_active,
        row_key=field.row_key,
        col_span=field.col_span,
        price_delta=None if field.price_delta is None else str(field.price_delta),
        options=[OptionIn(**o) for o in field.options],
        config=field.config,
        translations=field.translations,
        visibility_rule=field.visibility_rule,
        pricing_rule=field.pricing_rule,
    )


def _draft_out(schema: FormSchema) -> DraftOut:
    version = latest_version(schema)
    fields = FormField.objects.filter(schema=schema)
    return DraftOut(
        key=schema.key,
        title=schema.title,
        description=schema.description,
        design=schema.design,
        design_tokens=schema.design_tokens or design_tokens_for(schema.design),
        translations=schema.translations,
        base_fee=str(schema.base_fee),
        pricing_version=schema.pricing_version,
        is_retired=schema.retired_at is not None,
        draft_revision=schema.draft_revision,
        latest_version=version.number if version else None,
        fields=[_draft_field_out(f) for f in fields],
    )


def _admin_detail_out(schema: FormSchema) -> AdminFormDetailOut:
    version = latest_version(schema)
    fields = list(FormField.objects.filter(schema=schema))
    is_retired = schema.retired_at is not None
    latest_num = version.number if version else None
    return AdminFormDetailOut(
        key=schema.key,
        title=schema.title,
        description=schema.description,
        design=schema.design,
        design_tokens=schema.design_tokens or design_tokens_for(schema.design),
        translations=schema.translations,
        base_fee=str(schema.base_fee),
        pricing_version=schema.pricing_version,
        published_design_tokens=(version.design_tokens or design_tokens_for(version.design)) if version else {},
        status=form_status(is_retired, latest_num),
        is_retired=is_retired,
        retired_at=schema.retired_at,
        draft_revision=schema.draft_revision,
        latest_version=latest_num,
        latest_version_id=version.pk if version else None,
        created_at=schema.created_at,
        updated_at=schema.updated_at,
        fields=[_draft_field_out(f) for f in fields],
        published_fields=_published_fields(version) if version else [],
    )


# ---- Legacy default-form compatibility endpoints -------------------------


@router.get("/schema", response={200: PublishedOut, 404: dict, 401: dict})
def get_published(request: HttpRequest):
    can_read_published(request)
    schema = get_default_schema()
    if schema.retired_at is not None:
        raise HttpError(404, "Ende nuk ka formular të publikuar.")
    version = latest_version(schema)
    if version is None:
        raise HttpError(404, "Ende nuk ka formular të publikuar.")
    return _published_out(schema, version)


@router.get("/schema/manage", response=DraftOut)
def get_draft(request: HttpRequest):
    can_manage_schema(request)
    return _draft_out(get_default_schema())


@router.put("/schema/manage", response=DraftOut)
def put_draft(request: HttpRequest, payload: DraftIn):
    enforce_csrf(request)
    admin = can_manage_schema(request)
    _check_payload_size(request)
    updated = save_draft(
        DEFAULT_SCHEMA_KEY,
        [f.model_dump() for f in payload.fields],
        actor=admin,
        expected_draft_revision=payload.draft_revision,
    )
    return _draft_out(updated)


@router.post("/schema/manage/publish", response={200: PublishOut, 422: dict})
def post_publish(request: HttpRequest):
    enforce_csrf(request)
    admin = can_manage_schema(request)
    version = publish(DEFAULT_SCHEMA_KEY, actor=admin)
    return PublishOut(version=version.number)


# ---- Multi-form admin endpoints ------------------------------------------


@router.get("/admin/form-designs", response=list[FormDesignOut])
def admin_list_form_designs(request: HttpRequest):
    can_manage_schema(request)
    builtins = [
        FormDesignOut(key=key, name=key.title(), tokens=tokens, is_builtin=True)
        for key, tokens in BUILTIN_DESIGN_TOKENS.items()
    ]
    custom = [
        FormDesignOut(key=row.key, name=row.name, tokens=row.tokens, is_builtin=False)
        for row in FormDesign.objects.all()
    ]
    return [*builtins, *custom]


@router.post("/admin/form-designs", response={201: FormDesignOut, 401: dict, 403: dict, 409: dict, 422: dict})
def admin_create_form_design(request: HttpRequest, payload: FormDesignCreateIn):
    enforce_csrf(request)
    admin = can_manage_schema(request)
    key = payload.key.strip().lower()
    if key in BUILTIN_DESIGN_TOKENS:
        raise HttpError(422, "Ky çelës është i rezervuar për një dizajn të integruar.")
    name = payload.name.strip()
    if not name:
        raise HttpError(422, "Emri i dizajnit është i detyrueshëm.")
    try:
        design = FormDesign.objects.create(key=key, name=name, tokens=payload.tokens.model_dump())
    except IntegrityError as exc:
        raise HttpError(409, "Një variant dizajni me këtë çelës ekziston tashmë.") from exc
    record(admin, "forms", "form_design.created", {"design_key": design.key})
    return Status(201, FormDesignOut(key=design.key, name=design.name, tokens=design.tokens, is_builtin=False))


@router.put("/admin/form-designs/{key}", response={200: FormDesignOut, 401: dict, 403: dict, 404: dict, 422: dict})
def admin_update_form_design(request: HttpRequest, key: str, payload: FormDesignUpdateIn):
    enforce_csrf(request)
    admin = can_manage_schema(request)
    design = FormDesign.objects.filter(key=key).first()
    if design is None:
        raise HttpError(404, "Dizajni nuk u gjet.")
    name = payload.name.strip()
    if not name:
        raise HttpError(422, "Emri i dizajnit është i detyrueshëm.")
    design.name = name
    design.tokens = payload.tokens.model_dump()
    design.save(update_fields=["name", "tokens", "updated_at"])
    record(admin, "forms", "form_design.updated", {"design_key": design.key})
    return FormDesignOut(key=design.key, name=design.name, tokens=design.tokens, is_builtin=False)


@router.get("/admin/forms", response=AdminFormPageOut)
def admin_list_forms(
    request: HttpRequest,
    search: str = "",
    status: Literal["all", "draft", "published", "retired"] = "all",
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
):
    can_manage_schema(request)
    latest_ver_sq = (
        SchemaVersion.objects.filter(schema=OuterRef("pk"))
        .order_by("-number")
        .values("number")[:1]
    )
    latest_ver_id_sq = (
        SchemaVersion.objects.filter(schema=OuterRef("pk"))
        .order_by("-number")
        .values("pk")[:1]
    )
    field_count_sq = (
        FormField.objects.filter(schema=OuterRef("pk"))
        .order_by()
        .values("schema")
        .annotate(c=Count("pk"))
        .values("c")[:1]
    )
    version_count_sq = (
        SchemaVersion.objects.filter(schema=OuterRef("pk"))
        .order_by()
        .values("schema")
        .annotate(c=Count("pk"))
        .values("c")[:1]
    )
    has_version_exists = Exists(SchemaVersion.objects.filter(schema=OuterRef("pk")))

    qs = FormSchema.objects.annotate(
        latest_version_num=Subquery(latest_ver_sq, output_field=IntegerField()),
        latest_version_pk=Subquery(latest_ver_id_sq, output_field=IntegerField()),
        field_count=Coalesce(Subquery(field_count_sq, output_field=IntegerField()), 0),
        version_count=Coalesce(Subquery(version_count_sq, output_field=IntegerField()), 0),
    )

    term = search.strip()
    if term:
        qs = qs.filter(Q(title__icontains=term) | Q(key__icontains=term))
    if status == "retired":
        qs = qs.filter(retired_at__isnull=False)
    elif status == "published":
        qs = qs.filter(retired_at__isnull=True).filter(has_version_exists)
    elif status == "draft":
        qs = qs.filter(retired_at__isnull=True).exclude(has_version_exists)

    total_count = qs.count()
    rows = list(qs.order_by("-updated_at", "-id")[offset : offset + limit + 1])
    has_more = len(rows) > limit
    page_rows = rows[:limit]

    items = []
    for row in page_rows:
        is_retired = row.retired_at is not None
        latest_num: int | None = getattr(row, "latest_version_num", None)
        latest_pk: int | None = getattr(row, "latest_version_pk", None)
        items.append(
            AdminFormSummaryOut(
                key=row.key,
                title=row.title,
                description=row.description,
                design=row.design,
                status=form_status(is_retired, latest_num),
                is_retired=is_retired,
                draft_revision=row.draft_revision,
                latest_version=latest_num,
                latest_version_id=latest_pk,
                field_count=getattr(row, "field_count", 0),
                version_count=getattr(row, "version_count", 0),
                created_at=row.created_at,
                updated_at=row.updated_at,
                retired_at=row.retired_at,
            )
        )
    return AdminFormPageOut(items=items, total_count=total_count, has_more=has_more)


@router.post("/admin/forms", response=AdminFormDetailOut)
def admin_create_form(request: HttpRequest, payload: FormCreateIn):
    enforce_csrf(request)
    admin = can_manage_schema(request)
    _check_payload_size(request)
    schema = create_form(
        admin,
        payload.title,
        key=payload.key,
        description=payload.description,
        fields=[f.model_dump() for f in payload.fields],
        design=payload.design,
        design_tokens=payload.design_tokens.model_dump() if payload.design_tokens else None,
        translations=payload.translations,
        base_fee=payload.base_fee,
        pricing_version=payload.pricing_version,
    )
    return _admin_detail_out(schema)


@router.get("/admin/forms/{key}", response=AdminFormDetailOut)
def admin_get_form(request: HttpRequest, key: str):
    can_manage_schema(request)
    schema = get_schema_by_key(key)
    return _admin_detail_out(schema)


@router.patch("/admin/forms/{key}", response=AdminFormDetailOut)
def admin_patch_form(request: HttpRequest, key: str, payload: FormMetaPatchIn):
    enforce_csrf(request)
    admin = can_manage_schema(request)
    updated = update_form_metadata(
        admin,
        key,
        draft_revision=payload.draft_revision,
        title=payload.title,
        description=payload.description,
        design=payload.design,
        design_tokens=payload.design_tokens.model_dump() if payload.design_tokens else None,
        translations=payload.translations,
        base_fee=payload.base_fee,
        pricing_version=payload.pricing_version,
    )
    return _admin_detail_out(updated)


@router.put("/admin/forms/{key}/draft", response=AdminFormDetailOut)
def admin_put_form_draft(request: HttpRequest, key: str, payload: FormDraftSaveIn):
    enforce_csrf(request)
    admin = can_manage_schema(request)
    _check_payload_size(request)
    updated = save_draft(
        key,
        [f.model_dump() for f in payload.fields],
        actor=admin,
        expected_draft_revision=payload.draft_revision,
        title=payload.title,
        description=payload.description,
        design=payload.design,
        design_tokens=payload.design_tokens.model_dump() if payload.design_tokens else None,
        translations=payload.translations,
        base_fee=payload.base_fee,
        pricing_version=payload.pricing_version,
    )
    return _admin_detail_out(updated)


@router.post("/admin/forms/{key}/publish", response=FormPublishOut)
def admin_publish_form(request: HttpRequest, key: str, payload: FormPublishIn):
    enforce_csrf(request)
    admin = can_manage_schema(request)
    version = publish(
        key,
        actor=admin,
        expected_draft_revision=payload.draft_revision,
        expected_latest_version=payload.expected_latest_version,
        enforce_expected_version=True,
    )
    schema = get_schema_by_key(key)
    return FormPublishOut(
        key=schema.key,
        version=version.number,
        schema_version_id=version.pk,
        draft_revision=schema.draft_revision,
    )


@router.post("/admin/forms/{key}/retire", response=AdminFormDetailOut)
def admin_retire_form(request: HttpRequest, key: str, payload: FormRetireIn):
    enforce_csrf(request)
    admin = can_manage_schema(request)
    retired = retire_form(admin, key, expected_draft_revision=payload.draft_revision)
    return _admin_detail_out(retired)


@router.delete(
    "/admin/forms/{key}",
    response={204: None, 401: dict, 403: dict, 404: dict, 409: dict, 422: dict},
)
def admin_delete_draft_form(
    request: HttpRequest,
    key: str,
    draft_revision: int = Query(..., ge=1),
):
    enforce_csrf(request)
    admin = can_manage_schema(request)
    delete_draft_form(admin, key, expected_draft_revision=draft_revision)
    return Status(204, None)


@router.post("/admin/forms/{key}/clone", response=AdminFormDetailOut)
def admin_clone_form(request: HttpRequest, key: str):
    enforce_csrf(request)
    admin = can_manage_schema(request)
    cloned = clone_form(admin, key)
    return _admin_detail_out(cloned)


# ---- Multi-form signed-in portal endpoints -------------------------------


@router.get("/forms", response=PublishedFormPageOut)
def portal_list_forms(
    request: HttpRequest,
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
):
    can_read_published(request)
    latest_ver_sq = (
        SchemaVersion.objects.filter(schema=OuterRef("pk"))
        .order_by("-number")
        .values("number")[:1]
    )
    latest_ver_id_sq = (
        SchemaVersion.objects.filter(schema=OuterRef("pk"))
        .order_by("-number")
        .values("pk")[:1]
    )
    latest_ver_created_sq = (
        SchemaVersion.objects.filter(schema=OuterRef("pk"))
        .order_by("-number")
        .values("created_at")[:1]
    )
    latest_ver_title_sq = (
        SchemaVersion.objects.filter(schema=OuterRef("pk"))
        .order_by("-number")
        .values("title")[:1]
    )
    latest_ver_description_sq = (
        SchemaVersion.objects.filter(schema=OuterRef("pk"))
        .order_by("-number")
        .values("description")[:1]
    )
    latest_ver_translations_sq = (
        SchemaVersion.objects.filter(schema=OuterRef("pk"))
        .order_by("-number")
        .values("translations")[:1]
    )
    latest_ver_snapshot_sq = (
        SchemaVersion.objects.filter(schema=OuterRef("pk"))
        .order_by("-number")
        .values("snapshot")[:1]
    )
    latest_ver_base_fee_sq = (
        SchemaVersion.objects.filter(schema=OuterRef("pk"))
        .order_by("-number")
        .values("base_fee")[:1]
    )

    qs = (
        FormSchema.objects.filter(retired_at__isnull=True)
        .filter(Exists(SchemaVersion.objects.filter(schema=OuterRef("pk"))))
        .annotate(
            latest_version_num=Subquery(latest_ver_sq, output_field=IntegerField()),
            schema_version_id_val=Subquery(latest_ver_id_sq, output_field=IntegerField()),
            published_at_val=Subquery(latest_ver_created_sq, output_field=DateTimeField()),
            published_title_val=Subquery(latest_ver_title_sq),
            published_description_val=Subquery(latest_ver_description_sq),
            published_translations_val=Subquery(latest_ver_translations_sq, output_field=JSONField()),
            published_snapshot_val=Subquery(latest_ver_snapshot_sq, output_field=JSONField()),
            published_base_fee_val=Subquery(
                latest_ver_base_fee_sq,
                output_field=DecimalField(max_digits=10, decimal_places=2),
            ),
        )
    )
    total_count = qs.count()
    rows = list(qs.order_by("created_at", "id")[offset : offset + limit + 1])
    has_more = len(rows) > limit
    page_rows = rows[:limit]

    items = []
    for row in page_rows:
        published_title = getattr(row, "published_title_val", None)
        published_description = getattr(row, "published_description_val", None)
        title = str(published_title or row.title)
        snapshot = getattr(row, "published_snapshot_val", None)
        field_count = sum(
            1
            for field in snapshot
            if isinstance(field, dict) and field.get("is_active", True)
        ) if isinstance(snapshot, list) else 0
        base_fee = getattr(row, "published_base_fee_val", None) or Decimal("0.00")
        description = str(
            published_description
            if published_title and published_description is not None
            else row.description
        )
        items.append(
            PublishedFormSummaryOut(
                key=row.key,
                title=title,
                description=description,
                translations=row.published_translations_val or {},  # type: ignore[attr-defined]
                latest_version=row.latest_version_num,  # type: ignore[attr-defined]
                schema_version_id=row.schema_version_id_val,  # type: ignore[attr-defined]
                published_at=row.published_at_val,  # type: ignore[attr-defined]
                base_fee=f"{base_fee:.2f}",
                field_count=field_count,
            )
        )
    return PublishedFormPageOut(items=items, total_count=total_count, has_more=has_more)


@router.get("/forms/{key}", response=PublishedOut)
def portal_get_form(request: HttpRequest, key: str):
    can_read_published(request)
    schema = get_schema_by_key(key)
    if schema.retired_at is not None:
        raise HttpError(404, "Formulari nuk është i disponueshëm.")
    version = latest_version(schema)
    if version is None:
        raise HttpError(404, "Ende nuk ka formular të publikuar.")
    return _published_out(schema, version)
