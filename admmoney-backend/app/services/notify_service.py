"""Avisos al vendedor por WhatsApp (por ejemplo, cuando se confirma un pago con tarjeta).

Proveedores (variable NOTIFY_PROVIDER):
  callmebot  Gratis para uso personal. Una sola vez, desde tu WhatsApp, envía "I allow callmebot to send me messages"
             al +34 644 51 95 23 (consulta callmebot.com/blog/free-api-whatsapp-messages) y te dará una apikey -> CALLMEBOT_APIKEY.
  cloud      API oficial de WhatsApp Cloud (Meta): WHATSAPP_CLOUD_TOKEN, WHATSAPP_CLOUD_PHONE_ID y, para escribirte aunque no
             hayas hablado con ese número en 24 h, una plantilla aprobada con 1 variable: WHATSAPP_CLOUD_TEMPLATE (+ WHATSAPP_CLOUD_LANG).
Si no hay proveedor configurado, el aviso se omite sin afectar el pago.
"""
import json
import logging
import os
import re
import threading
import urllib.error
import urllib.parse
import urllib.request

log = logging.getLogger("mipuesto.notify")


def _seller() -> str:
    number = re.sub(r"\D", "", os.getenv("SELLER_WHATSAPP", "528674718298"))
    return number if len(number) > 10 else "52" + number


def provider() -> str:
    explicit = os.getenv("NOTIFY_PROVIDER", "").strip().lower()
    if explicit:
        return explicit
    if os.getenv("CALLMEBOT_APIKEY"):
        return "callmebot"
    if os.getenv("WHATSAPP_CLOUD_TOKEN") and os.getenv("WHATSAPP_CLOUD_PHONE_ID"):
        return "cloud"
    return ""


def _email_ok() -> bool:
    from . import email_service
    return bool(os.getenv("SELLER_EMAIL")) and email_service.configured()


def configured() -> bool:
    return provider() in ("callmebot", "cloud") or _email_ok()


def _send_callmebot(text: str) -> None:
    key = os.getenv("CALLMEBOT_APIKEY", "")
    url = "https://api.callmebot.com/whatsapp.php?" + urllib.parse.urlencode({"phone": "+" + _seller(), "text": text, "apikey": key})
    with urllib.request.urlopen(url, timeout=20) as resp:
        body = resp.read().decode(errors="ignore")
        if resp.status >= 300 or "error" in body.lower()[:200]:
            raise RuntimeError(body[:200])


def _send_cloud(text: str) -> None:
    template = os.getenv("WHATSAPP_CLOUD_TEMPLATE", "").strip()
    message = {"messaging_product": "whatsapp", "to": _seller()}
    if template:
        message.update(type="template", template={
            "name": template, "language": {"code": os.getenv("WHATSAPP_CLOUD_LANG", "es_MX")},
            "components": [{"type": "body", "parameters": [{"type": "text", "text": " ".join(text.split())[:900]}]}]})
    else:
        message.update(type="text", text={"body": text})
    req = urllib.request.Request(
        f"https://graph.facebook.com/v20.0/{os.getenv('WHATSAPP_CLOUD_PHONE_ID')}/messages", data=json.dumps(message).encode(),
        headers={"Authorization": f"Bearer {os.getenv('WHATSAPP_CLOUD_TOKEN')}", "Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=20):
        pass


def send_now(text: str) -> None:
    """Envía y lanza error si falla (para la prueba del panel)."""
    prov = provider()
    if prov not in ("callmebot", "cloud") and _email_ok():
        from . import email_service
        email_service.send(os.getenv("SELLER_EMAIL"), "MiPuesto: aviso", text)
        return
    if prov == "callmebot":
        _send_callmebot(text)
    elif prov == "cloud":
        _send_cloud(text)
    else:
        raise RuntimeError("No hay proveedor de avisos configurado.")


def notify_seller(text: str) -> None:
    """Aviso en segundo plano: nunca bloquea ni rompe el flujo de pago."""
    if not configured():
        return

    def run():
        try:
            send_now(text)
        except Exception as error:  # el aviso nunca debe afectar el pago
            log.warning("No se pudo enviar el aviso al vendedor: %s", error)
        # Además del WhatsApp, copia por correo si también está configurado
        if provider() in ("callmebot", "cloud") and _email_ok():
            try:
                from . import email_service
                email_service.send(os.getenv("SELLER_EMAIL"), "MiPuesto: aviso de pago", text)
            except Exception as error:
                log.warning("No se pudo enviar el aviso por correo: %s", error)

    threading.Thread(target=run, daemon=True).start()
