from datetime import datetime, timedelta, timezone
import jwt
from jwt import PyJWKClient
from fastapi import HTTPException
from sqlalchemy import select
from .config import settings
from .models import User
from .seed import DEMO_TRAVELER,DEMO_OPS

_jwks = None

def demo_token(db,role,provider_id=None):
    if settings.auth_mode!='demo' or not settings.demo_mode or settings.app_env=='production':
        raise HTTPException(403,'Demonstration sign-in is disabled')
    if role=='traveler':
        user=db.get(User,DEMO_TRAVELER)
    elif role=='ops':
        user=db.get(User,DEMO_OPS)
    else:
        q=select(User).where(User.role=='provider')
        if provider_id:
            q=q.where(User.provider_id==provider_id)
        user=db.scalar(q.order_by(User.id))
    if not user:
        raise HTTPException(404,'Demo identity not found')
    expires=datetime.now(timezone.utc)+timedelta(hours=12)
    token=jwt.encode({'sub':user.id,'exp':expires,'iss':'safari-os-demo','aud':'safari-os'},settings.auth_secret,algorithm='HS256')
    return {'token':token,'expires_at':expires.isoformat(),'user':{'id':user.id,'role':user.role,'display_name':user.display_name,'provider_id':user.provider_id},'is_demo':True}

def authenticate(db,token):
    global _jwks
    if settings.auth_mode=='local':
        from .accounts import local_identity
        return local_identity(db,token)
    try:
        if settings.auth_mode=='demo' and settings.demo_mode:
            claims=jwt.decode(token,settings.auth_secret,algorithms=['HS256'],audience='safari-os',issuer='safari-os-demo')
        else:
            if not settings.supabase_url:
                raise HTTPException(503,'Supabase authentication is not configured')
            issuer=settings.supabase_url.rstrip('/')+'/auth/v1'
            if _jwks is None:
                _jwks=PyJWKClient(issuer+'/.well-known/jwks.json',cache_keys=True)
            key=_jwks.get_signing_key_from_jwt(token)
            claims=jwt.decode(token,key.key,algorithms=['RS256','ES256'],audience=settings.supabase_jwt_audience,issuer=issuer)
        user=db.get(User,claims['sub'])
        if not user:
            raise HTTPException(403,'Verified identity has no SAFARI OS membership. Contact your administrator.')
        return user
    except HTTPException:
        raise
    except (jwt.PyJWTError,KeyError,ValueError):
        raise HTTPException(401,'Invalid or expired session') from None
