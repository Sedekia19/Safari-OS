"""Opt-in isolated PostgreSQL 18 verification. Never uses an existing database.

Creates a new SCRAM-protected, loopback-only cluster in ignored artifacts/,
runs real migrations and HTTP workflows, then stops only processes it created.
No credentials are accepted from or printed to command-line arguments.
"""
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError
import json
import os
import secrets
import socket
import subprocess
import sys
import time
import uuid

import psycopg2

API_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = API_ROOT.parents[1]
PG_BIN = Path('C:/Program Files/PostgreSQL/18/bin')
PG_PORT = 55433
API_PORT = 8069
CREATE_NO_WINDOW = getattr(subprocess, 'CREATE_NO_WINDOW', 0)


def assert_port_unused(port):
    with socket.socket() as client:
        client.settimeout(.5)
        if client.connect_ex(('127.0.0.1', port)) == 0:
            raise RuntimeError(f'Port {port} is already occupied; no process will be changed')


def main():
    for binary in ['initdb.exe', 'pg_ctl.exe', 'postgres.exe']:
        if not (PG_BIN / binary).is_file():
            raise RuntimeError('PostgreSQL18 binaries unavailable')
    assert_port_unused(PG_PORT)
    assert_port_unused(API_PORT)
    tag = time.strftime('%Y%m%d-%H%M%S') + '-' + uuid.uuid4().hex[:8]
    artifact = REPO_ROOT / 'artifacts' / ('postgres-verify-' + tag)
    artifact.mkdir(parents=True, exist_ok=False)
    data = artifact / 'data'
    password_file = artifact / 'temporary-password'
    password = secrets.token_urlsafe(36)
    password_file.write_text(password + '\n', encoding='ascii')
    (artifact / 'ownership.json').write_text(json.dumps({'purpose': 'SAFARI OS isolated verification', 'created_by': str(Path(__file__).resolve()), 'pg_port': PG_PORT, 'api_port': API_PORT, 'data_directory': str(data)}), encoding='utf-8')
    connection = dict(host='127.0.0.1', port=PG_PORT, user='safari_verify', password=password, dbname='postgres')
    env = os.environ.copy()
    env.update(DATABASE_URL=f'postgresql+psycopg2://safari_verify:{password}@127.0.0.1:{PG_PORT}/postgres', DEMO_MODE='true', APP_ENV='test', AUTH_SECRET=secrets.token_urlsafe(48), AT_MODE='local', AT_ENVIRONMENT='sandbox', AT_USERNAME='', AT_API_KEY='', AT_ALLOWED_RECIPIENTS='', LLM_API_KEY='', LLM_MODEL='', SUPABASE_URL='')
    started_pg = False
    api = None
    api_log = None
    report = {'result': 'FAIL', 'postgres_port': PG_PORT, 'api_port': API_PORT, 'no_existing_database_used': True}

    def run(command, *, cwd=API_ROOT, task_env=None):
        done = subprocess.run(command, cwd=cwd, env=task_env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=90, creationflags=CREATE_NO_WINDOW)
        if done.returncode:
            safe = (done.stderr or done.stdout or 'Command failed; inspect isolated logs')[-3000:].replace(password, '<redacted>')
            raise RuntimeError('Verification command failed: ' + safe)
        return done.stdout

    def call(path, body=None, token=None):
        request = Request(f'http://127.0.0.1:{API_PORT}/api' + path,
            data=json.dumps(body).encode() if body is not None else None,
            headers={'Content-Type': 'application/json', **({'Authorization': 'Bearer ' + token} if token else {})})
        try:
            with urlopen(request, timeout=30) as response:
                return response.status, json.loads(response.read())
        except HTTPError as error:
            return error.code, json.loads(error.read())

    try:
        run([str(PG_BIN/'initdb.exe'), '-D', str(data), '-U', 'safari_verify', '--pwfile=' + str(password_file), '--auth-host=scram-sha-256', '--auth-local=scram-sha-256', '--encoding=UTF8', '--locale=C'])
        started_pg = True
        run([str(PG_BIN/'pg_ctl.exe'), '-D', str(data), '-l', str(artifact/'postgres.log'), '-o', f'-h 127.0.0.1 -p {PG_PORT}', '-w', 'start'])
        started_pg = True
        with psycopg2.connect(**connection) as db:
            with db.cursor() as cursor:
                cursor.execute('SHOW data_directory')
                assert Path(cursor.fetchone()[0]).resolve() == data.resolve(), 'Refusing a different data directory'
                cursor.execute('SELECT version()')
                report['version'] = cursor.fetchone()[0]
                cursor.execute('SHOW listen_addresses')
                assert cursor.fetchone()[0] == '127.0.0.1'
                cursor.execute('SHOW password_encryption')
                assert cursor.fetchone()[0] == 'scram-sha-256'
        run([sys.executable, '-m', 'app.migrate'], task_env=env)
        run([sys.executable, '-m', 'app.migrate'], task_env=env)
        with psycopg2.connect(**connection) as db:
            with db.cursor() as cursor:
                cursor.execute('SELECT version FROM schema_versions ORDER BY version')
                versions = [row[0] for row in cursor.fetchall()]
                assert versions == [1, 2, 3], versions
                cursor.execute("SELECT relname,relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND c.relname<>'schema_versions'")
                tables = cursor.fetchall()
                assert tables and all(row[1] for row in tables)
                cursor.execute("SELECT table_name,column_name,data_type FROM information_schema.columns WHERE table_schema='public' AND column_name LIKE '%_minor'")
                currencies = cursor.fetchall()
                assert currencies and all(row[2] == 'bigint' for row in currencies), currencies
                cursor.execute('CREATE ROLE safari_read_probe NOLOGIN')
        denied = False
        with psycopg2.connect(**connection) as db:
            try:
                with db.cursor() as cursor:
                    cursor.execute('SET LOCAL ROLE safari_read_probe')
                    cursor.execute('SELECT * FROM journeys')
            except psycopg2.errors.InsufficientPrivilege:
                denied = True
                db.rollback()
        assert denied, 'Direct unprivileged table access was unexpectedly allowed'
        report.update(migrations_applied_twice=versions, rls_enabled_domain_tables=len(tables), monetary_columns_bigint=len(currencies), unprivileged_direct_access='denied')
        api_log = (artifact/'api.log').open('w', encoding='utf-8')
        api = subprocess.Popen([sys.executable, '-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', str(API_PORT), '--no-access-log'], cwd=API_ROOT, env=env, stdout=api_log, stderr=subprocess.STDOUT, creationflags=CREATE_NO_WINDOW)
        deadline = time.monotonic() + 30
        while True:
            try:
                status, health = call('/health')
                if status == 200: break
            except OSError:
                pass
            if api.poll() is not None or time.monotonic() > deadline:
                raise RuntimeError('Isolated test API failed to start; inspect ignored api.log')
            time.sleep(.25)
        assert health['demo_mode'] and health['sms_mode'] == 'local'
        _, identity = call('/auth/demo', {'role':'traveler'}); traveler = identity['token']
        _, identity = call('/auth/demo', {'role':'ops'}); ops = identity['token']
        request = 'I have $100 and six hours in Zanzibar. I want a cultural experience, authentic local food, and a sunset activity.'
        status, result = call('/journeys', {'request':request}, traveler)
        assert status == 201, result
        journey = result['journey']
        status, result = call('/journeys/' + journey['id'] + '/book', {'authorized':True}, traveler)
        assert status == 200, result
        bookings = [b for b in result['state']['bookings'] if b['journey_id'] == journey['id']]
        assert len(bookings) == 3
        for booking in bookings:
            status, result = call('/demo/sms', {'provider_id':booking['provider_id'],'text':'YES '+booking['reference'],'event_id':uuid.uuid4().hex}, ops)
            assert status == 200, result
        culture_activity = next(a for a in journey['activities'] if a['category'] == 'culture')
        original = next(b for b in bookings if b['activity_id'] == culture_activity['id'])
        cancellation = {'provider_id':original['provider_id'],'text':'FUTA '+original['reference'],'event_id':uuid.uuid4().hex}
        status, result = call('/demo/sms', cancellation, ops)
        assert status == 200, result
        recovery = next(r for r in result['state']['recoveries'] if r['journey_id'] == journey['id'])
        assert recovery['status'] == 'AWAITING_TRAVELER_APPROVAL' and len(recovery['affected_activity_ids']) == 2
        status, duplicate = call('/demo/sms', cancellation, ops)
        assert status == 200 and duplicate['duplicate']
        status, result = call('/recovery/' + recovery['id'] + '/approve', {'approved':True}, traveler)
        assert status == 200, result
        replacement = next(b for b in result['state']['bookings'] if b.get('recovery_id') == recovery['id'])
        assert replacement['status'] == 'PENDING_PROVIDER'
        unchanged = next(j for j in result['state']['journeys'] if j['id'] == journey['id'])
        assert next(a for a in unchanged['activities'] if a['id'] == culture_activity['id'])['status'] == 'CANCELED'
        status, result = call('/demo/sms', {'provider_id':replacement['provider_id'],'text':'NDIYO '+replacement['reference'],'event_id':uuid.uuid4().hex}, ops)
        assert status == 200, result
        recovered = next(j for j in result['state']['journeys'] if j['id'] == journey['id'])
        assert recovered['budget']['remaining_minor'] == 2700
        assert next(r for r in result['state']['recoveries'] if r['id'] == recovery['id'])['status'] == 'RECOVERED'
        report['http_recovery'] = {'result':'PASS','remaining_minor':2700,'currency':'USD','duplicate_cancellation':'idempotent','downstream_activities_checked':2,'confirmation_requires_provider':True}
        race_journeys = []
        travel_date = (date.today()+timedelta(days=10)).isoformat()
        for _ in range(2):
            status, result = call('/journeys', {'request':request + ' Travel date ' + travel_date,'idempotency_key':uuid.uuid4().hex}, traveler)
            assert status == 201, result
            race_journeys.append(result['journey'])
        providers = [next(a['provider_id'] for a in j['activities'] if a['category']=='culture') for j in race_journeys]
        assert providers[0] == providers[1]
        with psycopg2.connect(**connection) as db:
            with db.cursor() as cursor:
                cursor.execute('UPDATE provider_profiles SET capacity=1 WHERE id=%s', (providers[0],))
        def reserve(j):
            return call('/journeys/'+j['id']+'/book', {'authorized':True}, traveler)
        with ThreadPoolExecutor(max_workers=2) as pool:
            outcomes = list(pool.map(reserve, race_journeys))
        statuses = sorted(status for status,_ in outcomes)
        assert statuses == [200,409], outcomes
        _, state = call('/state', token=ops)
        journey_ids = {j['id'] for j in race_journeys}
        holds = [b for b in state['bookings'] if b['journey_id'] in journey_ids and b['provider_id'] == providers[0]]
        assert len(holds) == 1
        status, result = call('/demo/sms', {'provider_id':holds[0]['provider_id'],'text':'YES '+holds[0]['reference'],'event_id':uuid.uuid4().hex}, ops)
        assert status == 200, result
        _, state = call('/state', token=ops)
        assert sum(b['status']=='CONFIRMED' and b['journey_id'] in journey_ids and b['provider_id']==providers[0] for b in state['bookings']) == 1
        report.update(result='PASS', concurrent_request_statuses=statuses, confirmed_for_capacity_one=1, capacity_test_scope='One API worker, two simultaneous HTTP requests; row locks plus in-process serialization. Multi-replica safety is not claimed.', telecom_mode='local', real_money_moved=False)
    except Exception as error:
        report['error'] = str(error).replace(password, '<redacted>')
        raise
    finally:
        if api is not None:
            api.terminate()
            try: api.wait(timeout=10)
            except subprocess.TimeoutExpired:
                api.kill();api.wait(timeout=5)
            report['owned_api_stopped'] = api.poll() is not None
        if api_log is not None: api_log.close()
        if started_pg:
            stopped = subprocess.run([str(PG_BIN/'pg_ctl.exe'),'-D',str(data),'-m','fast','-w','stop'],capture_output=True,text=True,timeout=30,creationflags=CREATE_NO_WINDOW)
            report['owned_database_stopped'] = stopped.returncode == 0
        password_file.unlink(missing_ok=True)
        report['temporary_password_file_removed'] = not password_file.exists()
        report['artifact_directory'] = str(artifact)
        (artifact/'report.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
        print(json.dumps(report,indent=2))


if __name__ == '__main__':
    main()
