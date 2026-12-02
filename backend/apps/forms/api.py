from typing import Literal

from django.db import transaction
from django.http import HttpRequest
from ninja import Router, Schema
from ninja.errors import HttpError
from pydantic import Field

from apps.accounts.access import enforce_csrf

from .access import can_manage_schema, can_read_published
from .models import FormField, SchemaVersion
from .services import get_default_schema, latest_version, publish, save_draft

router = Router(tags=["forms"])


class OptionIn(Schema):
    value: str
    label: str
    price_delta: str | None = None
    price_multiplier: str | None = None


class FieldOut(Schema):
    field_key: str
    label: str
    field_type: str
    required: bool
    position: int
    price_delta: str | None = None
    options: list[OptionIn] = Field(default_factory=list)


class PublishedOut(Schema):
    version: int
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
    price_delta: str | None = None
    options: list[OptionIn] = Field(default_factory=list)


class DraftOut(Schema):
    latest_version: int | None
    fields: list[DraftFieldOut]


class DraftFieldIn(Schema):
    id: int | None = None
    label: str
    field_type: Literal[
        "text", "number", "date", "boolean", "select", "radio", "checkbox", "price_tier"
    ]
    required: bool = False
    is_active: bool = True
    price_delta: str | None = None
    options: list[OptionIn] = Field(default_factory=list)


class DraftIn(Schema):
    fields: list[DraftFieldIn]


class PublishOut(Schema):
    version: int


def _published_out(version: SchemaVersion) -> PublishedOut:
    fields = [
        FieldOut(
            field_key=f["field_key"],
            label=f["label"],
            field_type=f["field_type"],
            required=f["required"],
            position=f["position"],
            price_delta=f.get("price_delta"),
            options=[OptionIn(**o) for o in f.get("options", [])],
        )
        for f in version.snapshot
        if f.get("is_active", True)
    ]
    return PublishedOut(version=version.number, schema_version_id=version.pk, fields=fields)


@router.get("/schema", response={200: PublishedOut, 404: dict, 401: dict})
def get_published(request: HttpRequest):
    can_read_published(request)
    schema = get_default_schema()
    version = latest_version(schema)
    if version is None:
        raise HttpError(404, "Ende nuk ka formular të publikuar.")
    return _published_out(version)


@router.get("/schema/manage", response=DraftOut)
def get_draft(request: HttpRequest):
    can_manage_schema(request)
    schema = get_default_schema()
    version = latest_version(schema)
    fields = FormField.objects.filter(schema=schema)
    return DraftOut(
        latest_version=version.number if version else None,
        fields=[
            DraftFieldOut(
                id=f.pk,
                label=f.label,
                field_key=f.field_key,
                field_type=f.field_type,
                required=f.required,
                position=f.position,
                is_active=f.is_active,
                price_delta=None if f.price_delta is None else str(f.price_delta),
                options=[OptionIn(**o) for o in f.options],
            )
            for f in fields
        ],
    )


@router.put("/schema/manage", response=DraftOut)
def put_draft(request: HttpRequest, payload: DraftIn):
    enforce_csrf(request)
    can_manage_schema(request)
    schema = get_default_schema()
    if any(
        f.id is not None and not FormField.objects.filter(pk=f.id, schema=schema).exists()
        for f in payload.fields
    ):
        raise HttpError(422, "Fusha nuk i përket këtij formulari.")
    save_draft(schema, [f.model_dump() for f in payload.fields])
    return get_draft(request)


@router.post("/schema/manage/publish", response={200: PublishOut, 422: dict})
def post_publish(request: HttpRequest):
    enforce_csrf(request)
    can_manage_schema(request)
    with transaction.atomic():
        version = publish(get_default_schema())
    return PublishOut(version=version.number)
