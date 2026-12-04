"""Validated contracts. Strict integer minor units for every financial operation."""
from __future__ import annotations
from typing import Literal
from pydantic import BaseModel, Field, ConfigDict

class Contract(BaseModel):
    model_config = ConfigDict(extra='forbid')

class DemoLogin(Contract):
    role: Literal['traveler','provider','ops'] = 'traveler'
    provider_id: str | None = None

class JourneyRequest(Contract):
    request: str = Field(min_length=5,max_length=2000)
    idempotency_key: str | None = Field(default=None,max_length=120)
    preferences: Preferences | None = None

class Authorization(Contract):
    authorized: Literal[True]

class Respond(Contract):
    action: Literal['accept','decline','cancel']

class DemoSMS(Contract):
    provider_id: str
    text: str = Field(min_length=1,max_length=320)
    event_id: str = Field(min_length=1,max_length=120)

class Approve(Contract):
    approved: bool
    option_id: str | None = None
    authorized: bool = True

class AvailabilityUpdate(Contract):
    available: bool

class PaymentRequest(Contract):
    booking_id: str
    authorized: Literal[True]
    idempotency_key: str = Field(min_length=8,max_length=120)
    amount_minor: int | None = Field(default=None,gt=0,strict=True)

class ContactRequest(Contract):
    name: str = Field(min_length=1,max_length=80)
    phone: str = Field(pattern=r'^\+[1-9]\d{7,14}$')
    consent: Literal[True]

class SafetyRequest(Contract):
    journey_id: str | None = None
    message: str = Field(min_length=3,max_length=500)
    location: dict | None = None
    authorized: Literal[True]
    contact_ids: list[str] = Field(default_factory=list,max_length=10)

class TranslationRequest(Contract):
    text: str = Field(min_length=1,max_length=1000)
    target_language: Literal['en','sw']

class Preferences(Contract):
    destination: Literal['Zanzibar','Dar es Salaam','Arusha','Moshi'] = 'Zanzibar'
    budget_minor: int = Field(default=10000,ge=100,le=10000000000)
    currency: Literal['USD','TZS'] = 'USD'
    duration_minutes: int = Field(default=360,ge=60,le=720)
    group_size: int = Field(default=1,ge=1,le=50)
    language: Literal['en','sw'] = 'en'
    accessible: bool = False
    dietary: list[str] = Field(default_factory=list,max_length=5)
    interests: list[str] = Field(default_factory=lambda:['culture','food','sunset'],max_length=8)
    date: str
    start_minute: int = Field(default=720,ge=360,le=1200)
    extraction_mode: str = 'rules'

JourneyRequest.model_rebuild()
