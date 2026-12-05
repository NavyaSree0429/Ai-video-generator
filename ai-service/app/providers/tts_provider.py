import os
from typing import Dict, Any


class EdgeTTSProvider:
    """
    Free Edge-TTS adapter for natural Telugu and English narration.
    """

    VOICES = {
        "Telugu": "te-IN-ShrutiNeural",
        "English": "en-US-AriaNeural",
    }

    def __init__(self):
        self.name = "Edge-TTS"
        self.is_free_tier = True

    async def check_health(self) -> Dict[str, Any]:
        return {
            "provider": self.name,
            "available": True,
            "is_free_tier": True,
            "quota_status": "available",
            "voices": self.VOICES,
            "tasks": ["voiceover"],
        }

    async def synthesize(self, text: str, language: str, output_path: str) -> Dict[str, Any]:
        voice = self.VOICES.get(language, self.VOICES["English"])
        try:
            import edge_tts
            communicate = edge_tts.Communicate(text, voice)
            await communicate.save(output_path)
            return {
                "success": True,
                "provider": self.name,
                "voice": voice,
                "output_path": output_path,
            }
        except Exception as exc:
            return {
                "success": False,
                "provider": self.name,
                "error": str(exc),
            }
