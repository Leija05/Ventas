from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from ...models.schemas import CustomerCreate, CustomerResponse
from ...services import auth_service
from ...services.customer_service import CustomerService

router = APIRouter(prefix="/api/customers", tags=["Customers Directory"])


@router.get("", response_model=List[CustomerResponse])
def get_customers(_user: dict = Depends(auth_service.require_roles("admin", "cashier"))):
    return CustomerService.get_customers()


@router.post("", response_model=CustomerResponse, status_code=status.HTTP_201_CREATED)
def create_customer(
    data: CustomerCreate,
    _user: dict = Depends(auth_service.require_roles("admin", "cashier")),
):
    if not data.name or not data.name.strip():
        raise HTTPException(status_code=400, detail="El nombre del cliente es obligatorio")
    return CustomerService.create_customer(data)


@router.delete("/{customer_id}")
def delete_customer(
    customer_id: int,
    user: dict = Depends(auth_service.require_roles("admin")),
):
    deleted = CustomerService.delete_customer(customer_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Cliente no encontrado")
    auth_service.log_audit_event("delete", "customer", customer_id, user)
    return {"message": "Cliente eliminado"}
