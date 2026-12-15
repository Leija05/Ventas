"""Envío de correos por SMTP (Gmail con contraseña de aplicación, Brevo, Resend SMTP, etc.).

Variables: SMTP_HOST, SMTP_PORT (587), SMTP_USER, SMTP_PASSWORD, SMTP_FROM (opcional), SMTP_SECURITY (starttls | ssl).
"""
import os
import smtplib
import ssl
from email.message import EmailMessage
from typing import Optional


def configured() -> bool:
    return bool(os.getenv("SMTP_HOST") and os.getenv("SMTP_USER") and os.getenv("SMTP_PASSWORD"))


def send(to: str, subject: str, text: str, attachment: Optional[bytes] = None, filename: str = "reporte.pdf") -> None:
    if not configured():
        raise RuntimeError("El envío de correos no está configurado en el servidor.")
    sender = os.getenv("SMTP_FROM") or os.getenv("SMTP_USER")
    msg = EmailMessage()
    msg["From"], msg["To"], msg["Subject"] = sender, to, subject
    msg.set_content(text)
    if attachment:
        msg.add_attachment(attachment, maintype="application", subtype="pdf", filename=filename)
    host, port = os.getenv("SMTP_HOST"), int(os.getenv("SMTP_PORT", "587"))
    ctx = ssl.create_default_context()
    if os.getenv("SMTP_SECURITY", "starttls").lower() == "ssl" or port == 465:
        server = smtplib.SMTP_SSL(host, port, context=ctx, timeout=25)
    else:
        server = smtplib.SMTP(host, port, timeout=25)
        server.starttls(context=ctx)
    with server:
        server.login(os.getenv("SMTP_USER"), os.getenv("SMTP_PASSWORD"))
        server.send_message(msg)
