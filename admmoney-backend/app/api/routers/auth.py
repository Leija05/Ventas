from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from ...core.database import get_db
from ...core.rate_limit import auth_limiter, client_ip
from ...services import auth_service, business_service

router = APIRouter(prefix="/api/auth", tags=["Autenticación y Roles"])


class SetupRequest(BaseModel):
    username: str = Field(min_length=3, max_length=40)
    password: str = Field(min_length=6, max_length=100)
    full_name: str = Field(default="Dueño", max_length=80)
    pin: Optional[str] = Field(default=None, max_length=8)
    business_name: Optional[str] = Field(default=None, max_length=60)
    business_slogan: Optional[str] = Field(default=None, max_length=80)
    business_phone: Optional[str] = Field(default=None, max_length=30)
    business_mode: Optional[str] = Field(default=None, max_length=30)
    currency: Optional[str] = Field(default=None, max_length=10)
    country_code: Optional[str] = Field(default=None, max_length=6)


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=60)
    password: str = Field(min_length=1, max_length=100)


class PinLoginRequest(BaseModel):
    pin: str = Field(min_length=4, max_length=8)


class UserCreateRequest(BaseModel):
    username: str = Field(min_length=3, max_length=40)
    password: str = Field(min_length=6, max_length=100)
    full_name: str = Field(min_length=1, max_length=80)
    role: str = Field(default="cashier")
    pin: Optional[str] = Field(default=None, max_length=8)


class UserUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, max_length=80)
    role: Optional[str] = None
    password: Optional[str] = Field(default=None, max_length=100)
    pin: Optional[str] = Field(default=None, max_length=8)
    is_active: Optional[bool] = None


@router.get("/status")
def auth_status():
    count = get_db().users.count_documents({"is_active": True})
    return {"initialized": count > 0, "users_count": count}


@router.post("/setup")
def setup_admin(payload: SetupRequest, request: Request):
    auth_limiter.check(client_ip(request))
    user = auth_service.setup_initial_admin(
        username=payload.username,
        password=payload.password,
        full_name=payload.full_name,
        pin=payload.pin,
    )
    biz_updates = {}
    if payload.business_name:
        biz_updates["name"] = payload.business_name
    if payload.business_slogan:
        biz_updates["slogan"] = payload.business_slogan
    if payload.business_phone is not None:
        biz_updates["phone"] = payload.business_phone
    if payload.business_mode:
        biz_updates["business_mode"] = payload.business_mode
    if payload.currency:
        biz_updates["currency"] = payload.currency
    if payload.country_code:
        biz_updates["country_code"] = payload.country_code
    biz_updates["onboarding_completed"] = True
    business_service.save_business(biz_updates)

    token = auth_service.create_access_token(user)
    auth_service.log_audit_event("setup", "user", user["id"], user, "Cuenta administradora inicial creada")
    return {"access_token": token, "token_type": "bearer", "user": user}


@router.post("/login")
def login(payload: LoginRequest, request: Request):
    auth_limiter.check(client_ip(request))
    user = auth_service.authenticate_user(payload.username, payload.password)
    token = auth_service.create_access_token(user)
    return {"access_token": token, "token_type": "bearer", "user": user}


@router.post("/pin-login")
def pin_login(payload: PinLoginRequest, request: Request):
    auth_limiter.check(client_ip(request))
    user = auth_service.authenticate_pin(payload.pin)
    token = auth_service.create_access_token(user)
    return {"access_token": token, "token_type": "bearer", "user": user}


@router.get("/me")
def me(current_user: dict = Depends(auth_service.get_current_user)):
    return current_user


@router.get("/users")
def list_users(_admin: dict = Depends(auth_service.require_roles("admin"))):
    return auth_service.list_users()


@router.post("/users", status_code=201)
def create_user(payload: UserCreateRequest, admin: dict = Depends(auth_service.require_roles("admin"))):
    created = auth_service.create_user(
        username=payload.username,
        password=payload.password,
        full_name=payload.full_name,
        role=payload.role,
        pin=payload.pin,
    )
    auth_service.log_audit_event("create", "user", created["id"], admin, f"Usuario {created['username']} ({created['role']})")
    return created


@router.put("/users/{user_id}")
def update_user(user_id: int, payload: UserUpdateRequest, admin: dict = Depends(auth_service.require_roles("admin"))):
    updated = auth_service.update_user(user_id, payload.model_dump(exclude_unset=True))
    if not updated:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    auth_service.log_audit_event("update", "user", user_id, admin, f"Usuario {updated['username']} actualizado")
    return updated


@router.delete("/users/{user_id}")
def delete_user(user_id: int, admin: dict = Depends(auth_service.require_roles("admin"))):
    deleted = auth_service.delete_user(user_id, admin["id"])
    if not deleted:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    auth_service.log_audit_event("delete", "user", user_id, admin, "Usuario eliminado")
    return {"message": "Usuario eliminado"}


@router.get("/audit-logs")
def get_audit_logs(_admin: dict = Depends(auth_service.require_roles("admin"))):
    return list(get_db().audit_logs.find({}, {"_id": 0}).sort("created_at", -1).limit(50))
