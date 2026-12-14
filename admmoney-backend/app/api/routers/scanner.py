from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from ...models.schemas import ExpenseCreate, ExpenseResponse, ReceiptScanResponse
from ...services import auth_service
from ...services.expense_service import ExpenseService
from ...services.ticket_scanner import scan_receipt_image

router = APIRouter(prefix="/api/scanner", tags=["Receipt Scanner"])

MAX_RECEIPT_BYTES = 8 * 1024 * 1024


@router.post("/upload", response_model=ReceiptScanResponse)
async def upload_and_scan_receipt(
    file: UploadFile = File(...),
    _user: dict = Depends(auth_service.require_roles("admin", "cashier")),
):
    content_type = file.content_type or ""
    if not content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="El archivo debe ser una imagen válida (JPG, PNG, WEBP)")

    content = await file.read()
    if len(content) == 0:
        raise HTTPException(status_code=400, detail="El archivo está vacío")
    if len(content) > MAX_RECEIPT_BYTES:
        raise HTTPException(status_code=413, detail="La imagen supera el límite permitido de 8 MB")

    result = await scan_receipt_image(content, file.filename or "receipt.jpg")
    return result


@router.post("/confirm", response_model=ExpenseResponse)
def confirm_scanned_receipt_as_expense(
    expense_data: ExpenseCreate,
    user: dict = Depends(auth_service.require_roles("admin", "cashier")),
):
    created = ExpenseService.create(expense_data)
    auth_service.log_audit_event("create", "expense", created["id"], user, f"Ticket escaneado: {created['title']}")
    return created
