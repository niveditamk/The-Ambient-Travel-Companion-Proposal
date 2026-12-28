"""Reusable health router for deployments that mount the ML service elsewhere."""

from fastapi import APIRouter


router = APIRouter(tags=["system"])


@router.get("/health", include_in_schema=False)
async def health() -> dict[str, str]:
    return {"status": "ok"}
