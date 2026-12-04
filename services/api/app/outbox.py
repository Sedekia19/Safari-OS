"""Durable SMS outbox. Gateway outcomes are separate from booking confirmations."""
import threading
from sqlalchemy import select
from .db import SessionLocal
from .models import Communication,Journey,Event
from .integrations import sms

WRITE_LOCK=threading.Lock()
_stop=threading.Event()
_thread=None


def dispatch_once():
    # Serialize local SQLite writers; PostgreSQL additionally uses row locks.
    with WRITE_LOCK:
        with SessionLocal() as db:
            from .hospitality import queue_due_reminders
            queue_due_reminders(db)
            db.commit()
            msg=db.scalar(select(Communication).where(Communication.direction=='outbound',Communication.status=='QUEUED').order_by(Communication.created_at).with_for_update(skip_locked=True).limit(1))
            if not msg:return False
            msg.status='SENDING';db.commit()
            result=sms.send(msg.recipient,msg.text,authorized=True)
            msg.status=result.status;msg.external_id=result.external_id;msg.error=result.error
            # Recipient numbers and gateway raw payloads never enter operational events.
            db.add(Event(organization_id=msg.organization_id,journey_id=msg.journey_id,kind='communication',title='SMS recorded locally' if result.status=='LOCAL_ONLY' else 'SMS submitted to gateway' if result.status=='SUBMITTED' else 'SMS delivery requires attention',detail='Local demo event. No telecom network message was sent.' if result.status=='LOCAL_ONLY' else f'Gateway state: {result.status}. Submission is not a delivery or booking confirmation.',actor='communications'))
            db.commit();return True


def _run():
    while not _stop.is_set():
        try:
            if not dispatch_once(): _stop.wait(.6)
        except Exception:
            # Keep the worker alive. In-flight sends require reconciliation rather than retry.
            _stop.wait(1)


def start():
    global _thread
    _stop.clear()
    _thread=threading.Thread(target=_run,name='safari-sms-outbox',daemon=True);_thread.start()


def stop():
    _stop.set()
    if _thread:_thread.join(timeout=2)

