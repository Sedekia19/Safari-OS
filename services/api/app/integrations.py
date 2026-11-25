"""Africa's Talking HTTP adapter based on the official Python SDK contract.
https://github.com/AfricasTalkingLtd/africastalking-python/blob/master/africastalking/SMS.py
No local message is represented as a network delivery. Unknown outcomes are not retried.
"""
from dataclasses import dataclass
import httpx
from .config import settings

@dataclass(frozen=True)
class SendResult:
    status: str
    external_id: str | None = None
    error: str | None = None

class AfricasTalking:
    def send(self,to: str,message: str,*,authorized: bool) -> SendResult:
        if not authorized:
            return SendResult('BLOCKED',error='Explicit communication authorization required')
        if settings.at_mode == 'local':
            return SendResult('LOCAL_ONLY',error=None)
        allow={x.strip() for x in settings.at_allowed_recipients.split(',') if x.strip()}
        if to not in allow:
            return SendResult('BLOCKED',error='Recipient is not in AT_ALLOWED_RECIPIENTS')
        if not settings.at_api_key or not settings.at_username:
            return SendResult('NOT_CONFIGURED',error='Africa\'s Talking credentials required')
        if settings.at_mode == 'sandbox' and settings.at_username != 'sandbox':
            return SendResult('BLOCKED',error='Sandbox requires AT_USERNAME=sandbox')
        host='https://api.sandbox.africastalking.com' if settings.at_mode=='sandbox' else 'https://api.africastalking.com'
        payload={'username':settings.at_username,'to':to,'message':message,'bulkSMSMode':'1'}
        if settings.at_sender_id:
            payload['from']=settings.at_sender_id
        try:
            with httpx.Client(timeout=12) as client:
                r=client.post(host+'/version1/messaging',data=payload,headers={'apiKey':settings.at_api_key,'Accept':'application/json'})
                r.raise_for_status()
                recipients=r.json().get('SMSMessageData',{}).get('Recipients',[])
                if not recipients:
                    return SendResult('FAILED',error='Gateway returned no recipient result')
                item=recipients[0]
                if str(item.get('statusCode')) in {'101','102'}:
                    return SendResult('SUBMITTED',external_id=item.get('messageId'))
                return SendResult('FAILED',external_id=item.get('messageId'),error=str(item.get('status','Gateway rejected message'))[:180])
        except httpx.TimeoutException:
            return SendResult('UNKNOWN',error='Gateway timed out; outcome unknown. Reconcile before retrying.')
        except (httpx.HTTPError,ValueError,KeyError):
            return SendResult('FAILED',error='Gateway request failed; inspect integration configuration')

sms = AfricasTalking()
