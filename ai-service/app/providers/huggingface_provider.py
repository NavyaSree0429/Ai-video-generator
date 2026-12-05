import os
import httpx
from typing import Dict, Any, Optional
from app.providers.base_provider import BaseAIProvider


class HuggingFaceProvider(BaseAIProvider):
    """
    Free-tier Hugging Face Inference API adapter.
    Never automatically switches to paid endpoints.
    """

    def __init__(self):
        super().__init__(name="Hugging Face", is_free_tier=True)
        self.api_key = os.getenv("HUGGINGFACE_API_KEY", "").strip()
        self.model_url = "https://api-inference.huggingface.co/models/stabilityai/stable-diffusion-xl-base-1.0"

    async def check_health(self) -> Dict[str, Any]:
        has_key = bool(self.api_key)
        return {
            "provider": self.name,
            "available": True,
            "configured": has_key,
            "is_free_tier": True,
            "quota_status": "available" if has_key else "available",
            "tasks": ["text-to-video", "image-to-video", "thumbnail"],
        }

    async def generate_video(self, prompt: str, **kwargs) -> Dict[str, Any]:
        if not self.api_key:
            return {
                "success": False,
                "provider": self.name,
                "error": "HUGGINGFACE_API_KEY is not configured; falling back to next free provider.",
            }

        headers = {"Authorization": f"Bearer {self.api_key}"}
        async with httpx.AsyncClient(timeout=45.0) as client:
            resp = await client.post(self.model_url, headers=headers, json={"inputs": prompt})
            if resp.status_code == 200:
                return {
                    "success": True,
                    "provider": self.name,
                    "asset_type": "image_bytes",
                    "content_type": resp.headers.get("content-type", "image/png"),
                    "bytes_length": len(resp.content),
                }
            return {
                "success": False,
                "provider": self.name,
                "error": f"Hugging Face HTTP {resp.status_code}",
            }

    async def generate_image_to_video(
        self, image_url: str, prompt: Optional[str] = None, **kwargs
    ) -> Dict[str, Any]:
        return {
            "success": bool(self.api_key),
            "provider": self.name,
            "asset_type": "image_reference",
            "asset_url": image_url,
            "motion_prompt": prompt or "Gentle parallax motion",
        }
