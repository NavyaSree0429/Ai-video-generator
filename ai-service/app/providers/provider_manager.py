from typing import List, Dict, Any
from app.providers.base_provider import BaseAIProvider
from app.providers.pollinations_provider import PollinationsProvider
from app.providers.huggingface_provider import HuggingFaceProvider
from app.providers.gemini_provider import GeminiFreeProvider
from app.providers.tts_provider import EdgeTTSProvider


class ProviderManager:
    """
    Manages active free-tier AI providers, monitors quotas, and implements automatic fallback.
    STRICTLY avoids paid APIs as mandated by SRS FR-08 and SADD Section 5.5.
    """

    def __init__(self):
        self.providers: Dict[str, BaseAIProvider] = {}
        self.gemini = GeminiFreeProvider()
        self.tts = EdgeTTSProvider()

        self.register_provider(PollinationsProvider())
        self.register_provider(HuggingFaceProvider())

    def register_provider(self, provider: BaseAIProvider):
        if not provider.is_free_tier:
            raise ValueError(f"Provider {provider.name} violates strictly-free budget constraint.")
        self.providers[provider.name] = provider

    def get_available_providers(self) -> List[str]:
        return [name for name, p in self.providers.items() if p.is_available and p.is_free_tier]

    async def generate_with_fallback(self, operation: str, **kwargs) -> Dict[str, Any]:
        errors = []
        for name, provider in self.providers.items():
            if not (provider.is_available and provider.is_free_tier):
                continue
            try:
                if operation == "image-to-video":
                    result = await provider.generate_image_to_video(**kwargs)
                else:
                    result = await provider.generate_video(**kwargs)
                if result.get("success"):
                    return result
                errors.append(f"{name}: {result.get('error', 'failed')}")
            except Exception as exc:
                errors.append(f"{name}: {str(exc)}")

        return {
            "success": False,
            "error": "All free providers failed: " + "; ".join(errors),
        }

    async def get_all_provider_health(self) -> Dict[str, Any]:
        health_report = {}
        for name, provider in self.providers.items():
            try:
                health_report[name] = await provider.check_health()
            except Exception as exc:
                health_report[name] = {
                    "available": False,
                    "error": str(exc),
                    "is_free_tier": True,
                }
        health_report[self.gemini.name] = await self.gemini.check_health()
        health_report[self.tts.name] = await self.tts.check_health()
        return health_report


provider_manager = ProviderManager()
