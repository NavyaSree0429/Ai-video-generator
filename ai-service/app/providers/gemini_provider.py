import os
import httpx
from typing import Dict, Any, Optional


class GeminiFreeProvider:
    """
    Google Gemini Free Tier adapter for scripts, captions, hashtags, and Telugu/English translation.
    """

    def __init__(self):
        self.name = "Google Gemini"
        self.is_free_tier = True
        self.api_key = os.getenv("GEMINI_API_KEY", "").strip()
        self.endpoint = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent"

    async def check_health(self) -> Dict[str, Any]:
        return {
            "provider": self.name,
            "available": True,
            "configured": bool(self.api_key),
            "is_free_tier": True,
            "quota_status": "available",
            "tasks": ["script", "caption", "hashtag", "translate"],
        }

    async def generate_text(self, operation: str, prompt: str, language: str = "English", context: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        if not self.api_key:
            return {
                "success": False,
                "provider": self.name,
                "error": "GEMINI_API_KEY not configured",
            }

        instruction_map = {
            "script": f"Write a concise, engaging {language} short video script and visual scene description for: {prompt}",
            "caption": f"Write an engaging Instagram Reels caption in {language} for: {prompt}",
            "hashtag": f"Generate 8 relevant Instagram hashtags separated by spaces in {language} for: {prompt}",
            "translate": f"Translate the following text accurately into {language}: {prompt}",
        }
        full_prompt = instruction_map.get(operation, prompt)

        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                f"{self.endpoint}?key={self.api_key}",
                json={"contents": [{"parts": [{"text": full_prompt}]}]},
            )
            if resp.status_code == 200:
                payload = resp.json()
                text = (
                    payload.get("candidates", [{}])[0]
                    .get("content", {})
                    .get("parts", [{}])[0]
                    .get("text", "")
                )
                if text:
                    return {
                        "success": True,
                        "provider": self.name,
                        "output": text.strip(),
                    }
            return {
                "success": False,
                "provider": self.name,
                "error": f"Gemini HTTP {resp.status_code}",
            }
