import urllib.parse
import httpx
from typing import Dict, Any, Optional
from app.providers.base_provider import BaseAIProvider


class PollinationsProvider(BaseAIProvider):
    """
    Zero-cost Pollinations.ai free inference adapter for visual scene generation.
    """

    def __init__(self):
        super().__init__(name="Pollinations.ai", is_free_tier=True)
        self.base_url = "https://image.pollinations.ai/prompt"

    async def check_health(self) -> Dict[str, Any]:
        return {
            "provider": self.name,
            "available": True,
            "is_free_tier": True,
            "quota_status": "available",
            "tasks": ["text-to-video", "image-to-video", "thumbnail"],
        }

    async def generate_video(self, prompt: str, **kwargs) -> Dict[str, Any]:
        aspect_ratio = kwargs.get("aspectRatio", "9:16")
        width, height = (720, 1280) if aspect_ratio == "9:16" else (1280, 720) if aspect_ratio == "16:9" else (1024, 1024)
        encoded = urllib.parse.quote(prompt)
        image_url = f"{self.base_url}/{encoded}?width={width}&height={height}&nologo=true"
        return {
            "success": True,
            "provider": self.name,
            "asset_type": "image_frame",
            "asset_url": image_url,
            "width": width,
            "height": height,
        }

    async def generate_image_to_video(
        self, image_url: str, prompt: Optional[str] = None, **kwargs
    ) -> Dict[str, Any]:
        return {
            "success": True,
            "provider": self.name,
            "asset_type": "image_reference",
            "asset_url": image_url,
            "motion_prompt": prompt or "Smooth cinematic camera zoom and pan",
        }
