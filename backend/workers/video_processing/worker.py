"""Async transcoding worker (the showcase consumer for ADR-001/ADR-005).

Consumes ``video.uploaded``, performs transcoding, then emits ``video.published``.
The transcode step is stubbed with a delay; in production this is where the
worker pulls the raw object from storage, runs FFmpeg to produce renditions and
a thumbnail, writes them back, and (optionally) uses Celery for retries/scaling.
"""
import asyncio
import logging
import os

from youscout_common import Event, EventBus, EventType

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("youscout.worker")

bus = EventBus(os.environ["RABBITMQ_URL"])
TRANSCODE_SECONDS = float(os.environ.get("TRANSCODE_SECONDS", "2"))


async def handle_video_uploaded(event: Event) -> None:
    data = event.data
    logger.info("transcoding video %s", data["video_id"])
    await asyncio.sleep(TRANSCODE_SECONDS)  # stand-in for FFmpeg work
    logger.info("transcoded video %s -> publishing", data["video_id"])
    await bus.publish(Event(type=EventType.VIDEO_PUBLISHED.value, data=data))


async def main() -> None:
    await bus.connect()
    await bus.subscribe(
        "video-processing", [EventType.VIDEO_UPLOADED.value], handle_video_uploaded
    )
    logger.info("video-processing worker ready")
    await asyncio.Future()  # run forever


if __name__ == "__main__":
    asyncio.run(main())
