"""Live local API smoke test. Creates fictional demo records; never uses telecom.

Run with API running: python tests/e2e/http_scenario.py
This supplements isolated backend tests and does not replace browser QA.
"""
from __future__ import annotations

import argparse
import json
import uuid
from urllib.error import HTTPError
from urllib.parse import urlparse
from urllib.request import Request, urlopen


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument('--base-url', default='http://127.0.0.1:8000')
    args = parser.parse_args()
    base = args.base_url.rstrip('/')
    if urlparse(base).hostname not in {'localhost', '127.0.0.1', '::1'}:
        raise SystemExit('This fictional-record smoke test is restricted to a local API.')

    def call(method: str, path: str, data=None, token=None):
        headers = {'Content-Type': 'application/json'}
        if token:
            headers['Authorization'] = f'Bearer {token}'
        payload = None if data is None else json.dumps(data).encode()
        req = Request(base + path, data=payload, method=method, headers=headers)
        try:
            with urlopen(req, timeout=20) as response:
                return json.loads(response.read())
        except HTTPError as exc:
            detail = exc.read().decode()
            raise AssertionError(f'{method} {path} failed: HTTP {exc.code} {detail}') from exc

    health = call('GET', '/api/health')
    print('Health:', json.dumps(health))

    def login(role):
        result = call('POST', '/api/auth/demo', {'role': role})
        token = result.get('token') or result.get('access_token')
        assert token, 'Demo login did not return a token'
        return token

    traveler = login('traveler')
    ops = login('ops')
    initial = call('GET', '/api/state', token=ops)
    integrations = initial.get('integrations', {})
    at = integrations.get('africastalking') or integrations.get('sms')
    mode = integrations.get('at_mode') or integrations.get('sms_mode')
    if isinstance(at, dict):
        mode = mode or at.get('mode')
    if isinstance(at, str) and at in {'local', 'sandbox', 'production'}:
        mode = mode or at
    assert mode == 'local', f'Only AT local mode is safe for this smoke test; observed {integrations!r}'

    result = call('POST', '/api/journeys', {
        'request': 'I have $100 and six hours in Zanzibar. I want a cultural experience, authentic local food, and a sunset activity.',
        'idempotency_key': f'http-e2e-{uuid.uuid4()}',
    }, traveler)
    journey = result.get('journey', result)
    journey_id = journey['id']
    call('POST', f'/api/journeys/{journey_id}/book', {'authorized': True}, traveler)

    def state():
        return call('GET', '/api/state', token=ops)

    def sms(provider_id, text, event_id=None):
        return call('POST', '/api/demo/sms', {
            'provider_id': provider_id,
            'text': text,
            'event_id': event_id or f'http-e2e-{uuid.uuid4()}',
        }, ops)

    snapshot = state()
    bookings = [b for b in snapshot['bookings'] if b['journey_id'] == journey_id]
    assert bookings and all(b['status'] == 'PENDING_PROVIDER' for b in bookings)
    for booking in bookings:
        sms(booking['provider_id'], f"YES {booking['reference']}")
    snapshot = state()
    current = next(j for j in snapshot['journeys'] if j['id'] == journey_id)
    culture = next((a for a in current['activities'] if a.get('category') == 'culture'), current['activities'][0])
    original = next(b for b in bookings if b['activity_id'] == culture['id'])
    event_id = f'http-e2e-cancel-{uuid.uuid4()}'
    sms(original['provider_id'], f"CANCEL {original['reference']}", event_id)
    snapshot = state()
    recovery = next(r for r in snapshot['recoveries'] if r['journey_id'] == journey_id)
    assert recovery['options'], 'Expected at least one eligible recovery option'
    assert recovery['status'] == 'AWAITING_TRAVELER_APPROVAL'
    count_before = len(snapshot['recoveries'])
    sms(original['provider_id'], f"CANCEL {original['reference']}", event_id)
    assert len(state()['recoveries']) == count_before, 'Duplicate callback created a second recovery'

    call('POST', f"/api/recovery/{recovery['id']}/approve", {'approved': True}, traveler)
    pending = [b for b in state()['bookings'] if b['journey_id'] == journey_id and b['status'] == 'PENDING_PROVIDER']
    assert len(pending) == 1, 'Approval should create one pending replacement'
    replacement = pending[0]
    assert replacement['provider_id'] != original['provider_id']
    sms(replacement['provider_id'], f"NDIYO {replacement['reference']}")
    final = state()
    recovered = next(r for r in final['recoveries'] if r['id'] == recovery['id'])
    assert recovered['status'] == 'RECOVERED'
    final_booking = next(b for b in final['bookings'] if b['id'] == replacement['id'])
    assert final_booking['status'] == 'CONFIRMED'
    final_journey = next(j for j in final['journeys'] if j['id'] == journey_id)
    assert final_journey['budget']['remaining_minor'] >= 0
    assert final_journey['budget']['paid_minor'] == 0, 'A booking must not fabricate a payment'
    print(json.dumps({
        'result': 'PASS',
        'journey_id': journey_id,
        'initial_bookings': len(bookings),
        'original_reference': original['reference'],
        'replacement_reference': replacement['reference'],
        'recovery': recovered['status'],
        'duplicate_callback': 'deduplicated',
        'remaining_minor': final_journey['budget']['remaining_minor'],
        'paid_minor': final_journey['budget']['paid_minor'],
        'communication_mode': mode,
    }, indent=2))


if __name__ == '__main__':
    main()
