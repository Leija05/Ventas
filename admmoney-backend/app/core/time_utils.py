"""Utilidades de fecha y hora consistentes con la zona horaria del negocio."""
from datetime import date, datetime
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from .config import APP_TIMEZONE


def _tz(tz_name: str | None = None) -> ZoneInfo | None:
    target = tz_name or APP_TIMEZONE
    try:
        return ZoneInfo(target)
    except ZoneInfoNotFoundError:
        return None


def now_local(tz_name: str | None = None) -> datetime:
    tz = _tz(tz_name)
    if tz is not None:
        return datetime.now(tz)
    return datetime.now()


def today_local(tz_name: str | None = None) -> date:
    return now_local(tz_name).date()


def today_iso(tz_name: str | None = None) -> str:
    return today_local(tz_name).isoformat()


def now_iso(tz_name: str | None = None) -> str:
    return now_local(tz_name).replace(tzinfo=None).isoformat()
