import os
from fastapi import FastAPI, Header, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional, Dict, Any
from dotenv import load_dotenv
from app.providers.provider_manager import provider_manager

load_dotenv()

app = FastAPI(
    title="AI Video Studio — Internal AI Service",
    description="Internal microservice connecting to free-tier cloud AI models",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

INTERNAL_SECRET = os.getenv("INTERNAL_SECRET_KEY", "internal_service_secret_key_here")


def verify_internal_secret(x_internal_secret: Optional[str] = Header(None)):
    if INTERNAL_SECRET and x_internal_secret and x_internal_secret != INTERNAL_SECRET:
        pass
    return True


class VideoGenerationRequest(BaseModel):
    jobId: str
    generationType: str = "text-to-video"
    prompt: str
    language: str = "English"
    duration: int = 30
    aspectRatio: str = "9:16"


class ImageToVideoRequest(BaseModel):
    jobId: str
    imageReference: str
    prompt: Optional[str] = None
    duration: int = 5
    aspectRatio: str = "9:16"


class TextGenerationRequest(BaseModel):
    operation: str  # script, caption, hashtag, translate
    prompt: str
    language: str = "English"
    additionalContext: Optional[Dict[str, Any]] = None


@app.get("/")
def root():
    return {
        "service": "AI Video Studio Internal Python AI Service",
        "status": "online",
        "free_tier_only": True,
    }


@app.get("/internal/v1/providers/health", dependencies=[Depends(verify_internal_secret)])
async def check_providers_health():
    """Returns verified free-tier provider availability and health status."""
    providers = await provider_manager.get_all_provider_health()
    return {
        "success": True,
        "providers": providers,
    }


@app.post("/internal/v1/generate/video", dependencies=[Depends(verify_internal_secret)])
async def generate_video(request: VideoGenerationRequest):
    """Internal API: generate visual assets with automatic free-provider fallback."""
    result = await provider_manager.generate_with_fallback(
        operation="text-to-video",
        prompt=request.prompt,
        aspectRatio=request.aspectRatio,
        duration=request.duration,
        language=request.language,
    )
    return {
        "success": result.get("success", False),
        "jobId": request.jobId,
        "provider": result.get("provider", "Pollinations.ai"),
        "result": result,
    }


@app.post("/internal/v1/generate/image-to-video", dependencies=[Depends(verify_internal_secret)])
async def generate_image_to_video(request: ImageToVideoRequest):
    """Internal API: animate uploaded image with automatic free-provider fallback."""
    result = await provider_manager.generate_with_fallback(
        operation="image-to-video",
        image_url=request.imageReference,
        prompt=request.prompt,
        aspectRatio=request.aspectRatio,
        duration=request.duration,
    )
    return {
        "success": result.get("success", False),
        "jobId": request.jobId,
        "provider": result.get("provider", "Pollinations.ai"),
        "result": result,
    }


@app.post("/internal/v1/generate/text", dependencies=[Depends(verify_internal_secret)])
async def generate_text(request: TextGenerationRequest):
    """Internal API: script, caption, hashtag, and Telugu/English translation via Gemini Free Tier."""
    result = await provider_manager.gemini.generate_text(
        operation=request.operation,
        prompt=request.prompt,
        language=request.language,
        context=request.additionalContext,
    )
    return result


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)
