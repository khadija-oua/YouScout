import os
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import delete, select

from youscout_common import Event, EventBus, EventType, get_current_user

from .db import SessionLocal, init_db
from .models import Comment, FeedItem, Follow, Like, Rating

bus = EventBus(os.environ["RABBITMQ_URL"])


async def on_video_published(event: Event) -> None:
    """Build the feed read model from events. Idempotent on video_id (R5)."""
    d = event.data
    async with SessionLocal() as session:
        if await session.get(FeedItem, d["video_id"]):
            return
        session.add(
            FeedItem(
                video_id=d["video_id"],
                owner_id=d["owner_id"],
                description=d.get("description", ""),
                object_key=d.get("object_key", ""),
            )
        )
        await session.commit()


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    await bus.connect()
    await bus.subscribe("engagement.feed-builder", [EventType.VIDEO_PUBLISHED.value], on_video_published)
    yield
    await bus.close()


app = FastAPI(title="YouScout Engagement", lifespan=lifespan)


class CommentIn(BaseModel):
    text: str


class RatingIn(BaseModel):
    score: float


class ReportIn(BaseModel):
    reason: str


class FeedItemOut(BaseModel):
    video_id: str
    owner_id: str
    description: str


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.get("/feed", response_model=list[FeedItemOut])
async def feed(limit: int = 20, _user_id: str = Depends(get_current_user)):
    async with SessionLocal() as session:
        rows = await session.scalars(
            select(FeedItem).order_by(FeedItem.created_at.desc()).limit(limit)
        )
        items = rows.all()
    return [
        FeedItemOut(video_id=i.video_id, owner_id=i.owner_id, description=i.description)
        for i in items
    ]


@app.post("/videos/{video_id}/likes", status_code=status.HTTP_201_CREATED)
async def like(video_id: str, user_id: str = Depends(get_current_user)):
    async with SessionLocal() as session:
        exists = await session.scalar(
            select(Like).where(Like.user_id == user_id, Like.video_id == video_id)
        )
        if not exists:
            session.add(Like(user_id=user_id, video_id=video_id))
            await session.commit()
    return {"status": "liked"}


@app.delete("/videos/{video_id}/likes", status_code=status.HTTP_204_NO_CONTENT)
async def unlike(video_id: str, user_id: str = Depends(get_current_user)):
    async with SessionLocal() as session:
        await session.execute(
            delete(Like).where(Like.user_id == user_id, Like.video_id == video_id)
        )
        await session.commit()


@app.post("/videos/{video_id}/comments", status_code=status.HTTP_201_CREATED)
async def add_comment(video_id: str, body: CommentIn, user_id: str = Depends(get_current_user)):
    async with SessionLocal() as session:
        comment = Comment(user_id=user_id, video_id=video_id, text=body.text)
        session.add(comment)
        await session.commit()
        comment_id = comment.id
    await bus.publish(
        Event(
            type=EventType.COMMENT_CREATED.value,
            data={"comment_id": comment_id, "video_id": video_id, "user_id": user_id, "text": body.text},
        )
    )
    return {"id": comment_id}


@app.get("/videos/{video_id}/comments")
async def list_comments(video_id: str):
    async with SessionLocal() as session:
        rows = await session.scalars(
            select(Comment).where(Comment.video_id == video_id).order_by(Comment.created_at.desc())
        )
        return [{"id": c.id, "user_id": c.user_id, "text": c.text} for c in rows.all()]


@app.delete("/comments/{comment_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_comment(comment_id: str, user_id: str = Depends(get_current_user)):
    async with SessionLocal() as session:
        comment = await session.get(Comment, comment_id)
        if comment and comment.user_id == user_id:
            await session.delete(comment)
            await session.commit()
            await bus.publish(
                Event(type=EventType.COMMENT_DELETED.value, data={"comment_id": comment_id})
            )


@app.post("/videos/{video_id}/ratings", status_code=status.HTTP_201_CREATED)
async def rate(video_id: str, body: RatingIn, user_id: str = Depends(get_current_user)):
    async with SessionLocal() as session:
        rating = await session.scalar(
            select(Rating).where(Rating.user_id == user_id, Rating.video_id == video_id)
        )
        if rating:
            rating.score = body.score
        else:
            session.add(Rating(user_id=user_id, video_id=video_id, score=body.score))
        await session.commit()
    return {"status": "rated"}


@app.post("/users/{followee_id}/follow", status_code=status.HTTP_201_CREATED)
async def follow(followee_id: str, user_id: str = Depends(get_current_user)):
    if followee_id == user_id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "cannot follow yourself")
    async with SessionLocal() as session:
        exists = await session.scalar(
            select(Follow).where(Follow.follower_id == user_id, Follow.followee_id == followee_id)
        )
        if not exists:
            session.add(Follow(follower_id=user_id, followee_id=followee_id))
            await session.commit()
    return {"status": "following"}


@app.delete("/users/{followee_id}/follow", status_code=status.HTTP_204_NO_CONTENT)
async def unfollow(followee_id: str, user_id: str = Depends(get_current_user)):
    async with SessionLocal() as session:
        await session.execute(
            delete(Follow).where(Follow.follower_id == user_id, Follow.followee_id == followee_id)
        )
        await session.commit()


@app.post("/videos/{video_id}/report", status_code=status.HTTP_202_ACCEPTED)
async def report(video_id: str, body: ReportIn, user_id: str = Depends(get_current_user)):
    await bus.publish(
        Event(
            type=EventType.CONTENT_REPORTED.value,
            data={"video_id": video_id, "reporter_id": user_id, "reason": body.reason},
        )
    )
    return {"status": "reported"}
