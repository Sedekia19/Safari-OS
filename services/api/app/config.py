"""Server-only configuration. Secrets never appear in public snapshots."""
import os
import secrets
from dataclasses import dataclass, field


@dataclass
class Settings:
    database_url: str = field(default_factory=lambda: os.getenv('DATABASE_URL', 'sqlite:///./safari.db'))
    app_env: str = field(default_factory=lambda: os.getenv('APP_ENV', 'development'))
    demo_mode: bool = field(default_factory=lambda: os.getenv('DEMO_MODE', 'true').lower() == 'true')
    auth_mode: str = field(default_factory=lambda: os.getenv('AUTH_MODE', 'local'))
    auth_secret: str = field(default_factory=lambda: os.getenv('AUTH_SECRET') or secrets.token_urlsafe(48))
    at_mode: str = field(default_factory=lambda: os.getenv('AT_MODE', 'local'))
    at_environment: str = field(default_factory=lambda: os.getenv('AT_ENVIRONMENT', 'sandbox'))
    at_username: str = field(default_factory=lambda: os.getenv('AT_USERNAME', ''))
    at_api_key: str = field(default_factory=lambda: os.getenv('AT_API_KEY', ''))
    at_sender_id: str = field(default_factory=lambda: os.getenv('AT_SENDER_ID', ''))
    at_webhook_secret: str = field(default_factory=lambda: os.getenv('AT_WEBHOOK_SECRET', ''))
    at_allowed_recipients: str = field(default_factory=lambda: os.getenv('AT_ALLOWED_RECIPIENTS', ''))
    supabase_url: str = field(default_factory=lambda: os.getenv('SUPABASE_URL', ''))
    supabase_jwt_audience: str = field(default_factory=lambda: os.getenv('SUPABASE_JWT_AUDIENCE', 'authenticated'))
    llm_base_url: str = field(default_factory=lambda: os.getenv('LLM_BASE_URL', 'https://api.openai.com/v1'))
    llm_api_key: str = field(default_factory=lambda: os.getenv('LLM_API_KEY', ''))
    llm_model: str = field(default_factory=lambda: os.getenv('LLM_MODEL', ''))
    cors_origins: str = field(default_factory=lambda: os.getenv('CORS_ORIGINS', 'http://localhost:3000,http://localhost:5174,http://127.0.0.1:5174,http://localhost:5173,http://127.0.0.1:5173'))

    def validate(self):
        if self.auth_mode not in {'local','supabase','demo'}:
            raise RuntimeError('AUTH_MODE must be local, supabase, or demo')
        if self.app_env=='production' and self.auth_mode=='demo':
            raise RuntimeError('Production cannot enable demonstration authentication')
        if self.at_mode not in {'local', 'sandbox', 'production'}:
            raise RuntimeError('AT_MODE must be local, sandbox, or production')
        if self.app_env == 'production' and len(os.getenv('AUTH_SECRET', '')) < 32:
            raise RuntimeError('Production requires AUTH_SECRET of at least 32 characters')
        if self.app_env == 'production' and self.demo_mode:
            raise RuntimeError('Production cannot enable DEMO_MODE')
        if self.app_env == 'production' and self.auth_mode=='supabase' and not self.supabase_url:
            raise RuntimeError('Production requires SUPABASE_URL for verified JWT authentication')
        if self.at_mode == 'production' and self.at_environment != 'production':
            raise RuntimeError('Production SMS requires AT_ENVIRONMENT=production')
        return self


settings = Settings().validate()

