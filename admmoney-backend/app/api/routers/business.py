from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from ...services import business_service, license_service

router = APIRouter(prefix="/api", tags=["Negocio y Licencia"])


class ActivationRequest(BaseModel):
    token: str = Field(min_length=1, max_length=2000)


class BusinessUpdate(BaseModel):
    name: Optional[str] = Field(default=None, max_length=60)
    slogan: Optional[str] = Field(default=None, max_length=80)
    phone: Optional[str] = Field(default=None, max_length=30)
    # Imagen PNG/JPG como data URL (aprox. 500 KB máximo); "" la quita
    logo: Optional[str] = Field(default=None, max_length=700_000, pattern=r"^(data:image/(png|jpeg);base64,[A-Za-z0-9+/=]+)?$")


@router.get("/license/status")
def license_status():
    return license_service.get_status()


@router.post("/license/activate")
def license_activate(payload: ActivationRequest):
    try:
        return license_service.activate(payload.token)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))


@router.get("/business")
def read_business():
    return business_service.get_business()


@router.put("/business")
def update_business(payload: BusinessUpdate):
    return business_service.save_business(payload.model_dump(exclude_none=True))
