import uuid
import asyncio
import os
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException, status
from pydantic import BaseModel

from youscout_common import Event, EventBus, EventType, get_current_user

from .db import SessionLocal, init_db
from .models import Video
from .storage import ensure_bucket, presigned_get, presigned_put

bus = EventBus(os.environ["RABBITMQ_URL"])


async def on_video_published(event: Event) -> None:
    """Worker finished transcoding -> mark the video ready. Idempotent (R5)."""
    video_id = event.data["video_id"]
    async with SessionLocal() as session:
        video = await session.get(Video, video_id)
        if video and video.status != "published":
            video.status = "published"
            await session.commit()


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    await asyncio.to_thread(ensure_bucket)
    await bus.connect()
    await bus.subscribe("video.published-handler", [EventType.VIDEO_PUBLISHED.value], on_video_published)
    yield
    await bus.close()


app = FastAPI(title="YouScout Video", lifespan=lifespan)


class CreateVideoIn(BaseModel):
    description: str = ""
    hashtags: list[str] = []
    skills: list[str] = []


class CreateVideoOut(BaseModel):
    video_id: str
    upload_url: str
    object_key: str


class VideoOut(BaseModel):
    id: str
    owner_id: str
    description: str
    hashtags: list[str]
    skills: list[str]
    status: str
    playback_url: str | None = None


@app.get("/health")
async def health():
    return {"status": "ok"}

@app.post("/videos", response_model=CreateVideoOut, status_code=status.HTTP_201_CREATED)
async def create_video(body: CreateVideoIn, user_id: str = Depends(get_current_user)):
    video_id = str(uuid.uuid4())
    object_key = f"videos/{video_id}.mp4"
    video = Video(
        id=video_id,
        owner_id=user_id,
        description=body.description,
        hashtags=body.hashtags,
        skills=body.skills,
        object_key=object_key,
    )
    async with SessionLocal() as session:
        session.add(video)
        await session.commit()
    upload_url = await asyncio.to_thread(presigned_put, object_key)
    return CreateVideoOut(video_id=video_id, upload_url=upload_url, object_key=object_key)


@app.post("/videos/{video_id}/complete", status_code=status.HTTP_202_ACCEPTED)
async def complete_upload(video_id: str, user_id: str = Depends(get_current_user)):
    """Client calls this after PUTting the file to the presigned URL.
    Marks the upload done and emits video.uploaded for the transcoding worker."""
    async with SessionLocal() as session:
        video = await session.get(Video, video_id)
        if not video:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "video not found")
        if video.owner_id != user_id:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "not your video")
        video.status = "uploaded"
        await session.commit()
        payload = {
            "video_id": video.id,
            "owner_id": video.owner_id,
            "object_key": video.object_key,
            "description": video.description,
            "hashtags": video.hashtags,
            "skills": video.skills,
        }
    await bus.publish(Event(type=EventType.VIDEO_UPLOADED.value, data=payload))
    return {"status": "processing"}


@app.get("/videos/{video_id}", response_model=VideoOut)
async def get_video(video_id: str):
    async with SessionLocal() as session:
        video = await session.get(Video, video_id)
    if not video or video.status == "deleted":
        raise HTTPException(status.HTTP_404_NOT_FOUND, "video not found")
    playback = None
    if video.status == "published":
        playback = await asyncio.to_thread(presigned_get, video.object_key)
    return VideoOut(
        id=video.id,
        owner_id=video.owner_id,
        description=video.description,
        hashtags=video.hashtags,
        skills=video.skills,
        status=video.status,
        playback_url=playback,
    )


@app.delete("/videos/{video_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_video(video_id: str, user_id: str = Depends(get_current_user)):
    async with SessionLocal() as session:
        video = await session.get(Video, video_id)
        if not video:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "video not found")
        if video.owner_id != user_id:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "not your video")
        video.status = "deleted"
        await session.commit()
    await bus.publish(Event(type=EventType.VIDEO_DELETED.value, data={"video_id": video_id}))
