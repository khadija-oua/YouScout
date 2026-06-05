"""Event schema and a thin async event bus over a RabbitMQ topic exchange.

This is the backbone referenced by ADR-001/ADR-003: services publish events and
react to them instead of calling each other synchronously. The routing key of
every message is its event type (e.g. ``video.uploaded``), so a consumer simply
binds a queue to the routing keys it cares about.
"""
from __future__ import annotations

import asyncio
import enum
import logging
from datetime import datetime, timezone
from typing import Awaitable, Callable, Iterable
from uuid import uuid4

import aio_pika
from pydantic import BaseModel, Field

logger = logging.getLogger("youscout.events")

EXCHANGE_NAME = "youscout.events"


class EventType(str, enum.Enum):
    USER_REGISTERED = "user.registered"
    USER_DEACTIVATED = "user.deactivated"
    VIDEO_UPLOADED = "video.uploaded"
    VIDEO_PUBLISHED = "video.published"
    VIDEO_DELETED = "video.deleted"
    VIDEO_DEACTIVATED = "video.deactivated"
    COMMENT_CREATED = "comment.created"
    COMMENT_DELETED = "comment.deleted"
    COMMENT_DEACTIVATED = "comment.deactivated"
    CONTENT_REPORTED = "content.reported"
    SKILL_UPDATED = "skill.updated"


class Event(BaseModel):
    """A versioned event envelope. ``data`` carries the type-specific payload."""

    id: str = Field(default_factory=lambda: str(uuid4()))
    type: str
    version: int = 1
    occurred_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    data: dict


Handler = Callable[[Event], Awaitable[None]]


class EventBus:
    def __init__(self, url: str) -> None:
        self._url = url
        self._connection: aio_pika.RobustConnection | None = None
        self._channel: aio_pika.abc.AbstractChannel | None = None
        self._exchange: aio_pika.abc.AbstractExchange | None = None

    async def connect(self, retries: int = 15, delay: float = 3.0) -> None:
        last_error: Exception | None = None
        for attempt in range(1, retries + 1):
            try:
                self._connection = await aio_pika.connect_robust(self._url)
                self._channel = await self._connection.channel()
                await self._channel.set_qos(prefetch_count=10)
                self._exchange = await self._channel.declare_exchange(
                    EXCHANGE_NAME, aio_pika.ExchangeType.TOPIC, durable=True
                )
                logger.info("connected to event broker")
                return
            except Exception as exc:  # broker may not be ready yet on boot
                last_error = exc
                logger.warning("broker connect failed (%s/%s): %s", attempt, retries, exc)
                await asyncio.sleep(delay)
        raise RuntimeError(f"could not connect to broker: {last_error}")

    async def publish(self, event: Event) -> None:
        assert self._exchange is not None, "bus not connected"
        message = aio_pika.Message(
            body=event.model_dump_json().encode(),
            content_type="application/json",
            delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
        )
        await self._exchange.publish(message, routing_key=event.type)
        logger.info("published %s (%s)", event.type, event.id)

    async def subscribe(
        self, queue_name: str, routing_keys: Iterable[str], handler: Handler
    ) -> None:
        assert self._channel is not None and self._exchange is not None, "bus not connected"
        queue = await self._channel.declare_queue(queue_name, durable=True)
        for routing_key in routing_keys:
            await queue.bind(self._exchange, routing_key=routing_key)

        async def _on_message(message: aio_pika.abc.AbstractIncomingMessage) -> None:
            async with message.process():  # ack on success, requeue on raise
                event = Event.model_validate_json(message.body.decode())
                await handler(event)

        await queue.consume(_on_message)
        logger.info("subscribed %s to %s", queue_name, list(routing_keys))

    async def close(self) -> None:
        if self._connection is not None:
            await self._connection.close()
