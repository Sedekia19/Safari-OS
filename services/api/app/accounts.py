"""Password accounts and revocable, opaque browser sessions for local deployment."""
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import secrets
import time

from fastapi import Depends, HTTPException, Request, Response
from pydantic import Field, field_validator
from sqlalchemy import delete, select

from .config import settings
from .contracts import Contract
from .domain import record
from .models import LoginSession, Organization, TravelerProfile, User, UserCredential
from .seed import DEMO_ORG

COOKIE='safari_session'
_attempts=defaultdict(deque)


class SignIn(Contract):
    email: str = Field(min_length=3,max_length=254,pattern=r'^[^\s@]+@[^\s@]+\.[^\s@]+$')
    password: str = Field(min_length=1,max_length=128)

    @field_validator('email',mode='before')
    @classmethod
    def normalize_email(cls,value):
        return value.strip().lower() if isinstance(value,str) else value


class SignUp(SignIn):
    display_name: str = Field(min_length=2,max_length=80)
    password: str = Field(min_length=10,max_length=128)
    referral_code: str|None=Field(default=None,max_length=30,pattern=r'^SF-[A-Fa-f0-9]{10}$')

    @field_validator('display_name',mode='before')
    @classmethod
    def clean_name(cls,value):
        return value.strip() if isinstance(value,str) else value


def password_hash(password,salt=None):
    salt=salt or secrets.token_hex(16)
    digest=hashlib.scrypt(password.encode(),salt=bytes.fromhex(salt),n=16384,r=8,p=1,dklen=32).hex()
    return 'scrypt$'+salt+'$'+digest


def valid_password(password,encoded):
    try:
        algorithm,salt,_=encoded.split('$')
        return algorithm=='scrypt' and hmac.compare_digest(password_hash(password,salt),encoded)
    except (ValueError,TypeError):return False


def token_hash(token):
    return hashlib.sha256(token.encode()).hexdigest()


_DUMMY_HASH=password_hash('invalid-account-password','0'*32)


def local_identity(db,token):
    session=db.scalar(select(LoginSession).where(LoginSession.token_hash==token_hash(token)))
    if not session or datetime.fromisoformat(session.expires_at)<=datetime.now(timezone.utc):
        raise HTTPException(401,'Invalid or expired session. Please sign in again.')
    user=db.get(User,session.user_id)
    if not user:raise HTTPException(401,'This account is no longer available')
    return user


def membership(user):
    return {'id':user.id,'role':user.role,'display_name':user.display_name,'provider_id':user.provider_id}


def create_account(db,email,password,name,*,role='traveler',organization_id=DEMO_ORG,provider_id=None):
    if not db.get(Organization,organization_id):
        raise HTTPException(503,'Account enrollment is not configured for this organization')
    if db.scalar(select(UserCredential).where(UserCredential.email==email.lower().strip())):
        raise HTTPException(409,'An account with this email already exists. Sign in instead.')
    user=record(db,User(organization_id=organization_id,role=role,display_name=name,provider_id=provider_id))
    record(db,UserCredential(user_id=user.id,email=email.lower().strip(),password_hash=password_hash(password)))
    if role=='traveler':record(db,TravelerProfile(user_id=user.id,language='en'))
    return user


def start_session(db,user,response):
    token=secrets.token_urlsafe(32)
    expiry=datetime.now(timezone.utc)+timedelta(hours=8)
    db.execute(delete(LoginSession).where(LoginSession.expires_at<datetime.now(timezone.utc).isoformat()))
    record(db,LoginSession(user_id=user.id,token_hash=token_hash(token),expires_at=expiry.isoformat()))
    response.set_cookie(COOKIE,token,max_age=8*3600,httponly=True,secure=settings.app_env=='production',samesite='lax',path='/api')
    return {'user':membership(user),'expires_at':expiry.isoformat()}


def local_only():
    if settings.auth_mode!='local':raise HTTPException(403,'Password accounts are not enabled for this authentication mode')


def register_accounts(app,database,identity):
    @app.middleware('http')
    async def account_origin_guard(request,call_next):
        # SameSite cookies plus an origin check protect cookie-authenticated writes.
        if settings.auth_mode=='local' and request.method in {'POST','PATCH','PUT','DELETE'}:
            origin=request.headers.get('origin')
            allowed={x.strip() for x in settings.cors_origins.split(',')}
            allowed.add(str(request.base_url).rstrip('/'))
            if origin and origin not in allowed:
                from fastapi.responses import JSONResponse
                return JSONResponse({'detail':'Request origin is not allowed'},status_code=403)
        return await call_next(request)

    @app.post('/api/auth/register',status_code=201)
    def register(body:SignUp,response:Response,db=Depends(database)):
        local_only()
        # Public enrollment always creates a traveler; privileged roles are provisioned by CLI.
        if not settings.demo_mode:
            raise HTTPException(403,'Public registration is disabled. Contact your organization administrator.')
        from .travel_models import LoyaltyAccount
        referrer=None
        if body.referral_code:
            referrer=db.scalar(select(LoyaltyAccount).where(LoyaltyAccount.referral_code==body.referral_code.upper()))
            if not referrer:raise HTTPException(422,'Referral code is not valid')
        user=create_account(db,body.email,body.password,body.display_name)
        record(db,LoyaltyAccount(traveler_id=user.id,referral_code='SF-'+secrets.token_hex(5).upper(),referred_by=referrer.traveler_id if referrer else None))
        return start_session(db,user,response)

    @app.post('/api/auth/login')
    def login(body:SignIn,request:Request,response:Response,db=Depends(database)):
        local_only()
        key=(request.client.host if request.client else 'local',body.email)
        bucket=_attempts[key];current=time.monotonic()
        while bucket and bucket[0]<current-300:bucket.popleft()
        if len(bucket)>=8:raise HTTPException(429,'Too many sign-in attempts. Try again in five minutes.')
        bucket.append(current)
        credential=db.scalar(select(UserCredential).where(UserCredential.email==body.email))
        # Use the same work factor for unknown addresses to reduce timing differences.
        encoded=credential.password_hash if credential else _DUMMY_HASH
        valid=valid_password(body.password,encoded)
        if not credential or not valid:raise HTTPException(401,'Email or password is incorrect')
        bucket.clear()
        return start_session(db,db.get(User,credential.user_id),response)

    @app.post('/api/auth/logout')
    def logout(request:Request,response:Response,db=Depends(database)):
        local_only()
        token=request.cookies.get(COOKIE,'')
        if token:
            session=db.scalar(select(LoginSession).where(LoginSession.token_hash==token_hash(token)))
            if session:
                from .travel_safety import stop_location
                stop_location(db,session.user_id)
            db.execute(delete(LoginSession).where(LoginSession.token_hash==token_hash(token)))
        response.delete_cookie(COOKIE,path='/api',httponly=True,secure=settings.app_env=='production',samesite='lax')
        return {'signed_out':True}


if __name__=='__main__':
    import argparse
    import getpass
    from .db import SessionLocal
    from .migrate import migrate
    parser=argparse.ArgumentParser(description='Provision a SAFARI OS password account without exposing a password in arguments.')
    parser.add_argument('--email',required=True)
    parser.add_argument('--name',required=True)
    parser.add_argument('--role',choices=['traveler','provider','ops'],default='traveler')
    parser.add_argument('--organization',default=DEMO_ORG)
    parser.add_argument('--provider-id')
    args=parser.parse_args()
    password=getpass.getpass('Password (at least 10 characters): ')
    body=SignUp(email=args.email,password=password,display_name=args.name)
    if password!=getpass.getpass('Confirm password: '):raise SystemExit('Passwords do not match')
    if args.role=='provider' and not args.provider_id:raise SystemExit('Provider accounts require --provider-id')
    migrate()
    with SessionLocal() as db:
        if args.provider_id:
            from .models import Provider
            provider=db.get(Provider,args.provider_id)
            if not provider or provider.organization_id!=args.organization:raise SystemExit('Provider is not in this organization')
        create_account(db,body.email,body.password,body.display_name,role=args.role,organization_id=args.organization,provider_id=args.provider_id)
        db.commit()
    print('Account created. Sign in through the website.')
