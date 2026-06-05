import os
from contextlib import asynccontextmanager
from uuid import uuid4

from fastapi import Depends, FastAPI, HTTPException, status
from pydantic import BaseModel, EmailStr
from sqlalchemy import select

from youscout_common import Event, EventBus, EventType, create_token, get_current_user

from .db import SessionLocal, init_db
from .models import User, hash_password, verify_password

bus = EventBus(os.environ["RABBITMQ_URL"])


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    await bus.connect()
    yield
    await bus.close()


app = FastAPI(title="YouScout Identity", lifespan=lifespan)


class RegisterIn(BaseModel):
    email: EmailStr
    password: str
    display_name: str = ""


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user_id: str


class ProfileOut(BaseModel):
    id: str
    email: str
    display_name: str


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.post("/auth/register", response_model=TokenOut, status_code=status.HTTP_201_CREATED)
async def register(body: RegisterIn):
    async with SessionLocal() as session:
        exists = await session.scalar(select(User).where(User.email == body.email))
        if exists:
            raise HTTPException(status.HTTP_409_CONFLICT, "email already registered")
        user = User(
            email=body.email,
            password_hash=hash_password(body.password),
            display_name=body.display_name or body.email.split("@")[0],
        )
        session.add(user)
        await session.commit()

    await bus.publish(
        Event(
            type=EventType.USER_REGISTERED.value,
            data={"user_id": user.id, "email": user.email, "display_name": user.display_name},
        )
    )
    return TokenOut(access_token=create_token(user.id), user_id=user.id)


@app.post("/auth/login", response_model=TokenOut)
async def login(body: LoginIn):
    async with SessionLocal() as session:
        user = await session.scalar(select(User).where(User.email == body.email))
    if not user or not user.active or not verify_password(body.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "invalid credentials")
    return TokenOut(access_token=create_token(user.id), user_id=user.id)


@app.post("/auth/oauth/{provider}", response_model=TokenOut)
async def oauth_login(provider: str, body: dict):
    """Mocked third-party login. Real impl verifies the provider token, then
    creates or links a local account. Here we accept an email and upsert."""
    email = body.get("email") or f"{provider}_{uuid4().hex[:8]}@example.com"
    async with SessionLocal() as session:
        user = await session.scalar(select(User).where(User.email == email))
        created = user is None
        if created:
            user = User(email=email, display_name=email.split("@")[0])
            session.add(user)
            await session.commit()
    if created:
        await bus.publish(
            Event(
                type=EventType.USER_REGISTERED.value,
                data={"user_id": user.id, "email": user.email, "display_name": user.display_name},
            )
        )
    return TokenOut(access_token=create_token(user.id), user_id=user.id)


@app.get("/users/me", response_model=ProfileOut)
async def me(user_id: str = Depends(get_current_user)):
    async with SessionLocal() as session:
        user = await session.get(User, user_id)
    if not user:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "user not found")
    return ProfileOut(id=user.id, email=user.email, display_name=user.display_name)


@app.get("/users/{user_id}", response_model=ProfileOut)
async def get_user(user_id: str):
    async with SessionLocal() as session:
        user = await session.get(User, user_id)
    if not user or not user.active:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "user not found")
    return ProfileOut(id=user.id, email=user.email, display_name=user.display_name)


@app.delete("/users/me", status_code=status.HTTP_204_NO_CONTENT)
async def close_account(user_id: str = Depends(get_current_user)):
    async with SessionLocal() as session:
        user = await session.get(User, user_id)
        if user:
            user.active = False
            await session.commit()
    await bus.publish(
        Event(type=EventType.USER_DEACTIVATED.value, data={"user_id": user_id})
    )
