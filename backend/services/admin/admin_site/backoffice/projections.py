"""Apply inbound domain events to the back-office read models.

Each handler is idempotent (R5): events may be redelivered, so we upsert by id.
"""
import logging

from youscout_common.events import Event, EventType

from .models import CommentProjection, Report, UserProjection, VideoProjection

logger = logging.getLogger("backoffice.projections")


def apply(event: Event) -> None:
    handler = _HANDLERS.get(event.type)
    if handler is None:
        return
    handler(event.data)


def _user_registered(d):
    UserProjection.objects.update_or_create(
        id=d["user_id"],
        defaults={"email": d.get("email", ""), "display_name": d.get("display_name", ""), "active": True},
    )


def _user_deactivated(d):
    UserProjection.objects.filter(id=d["user_id"]).update(active=False)


def _video_seen(d):
    VideoProjection.objects.update_or_create(
        id=d["video_id"],
        defaults={
            "owner_id": d.get("owner_id", ""),
            "description": d.get("description", ""),
            "status": "published" if d.get("_published") else "uploaded",
        },
    )


def _video_published(d):
    VideoProjection.objects.update_or_create(
        id=d["video_id"],
        defaults={
            "owner_id": d.get("owner_id", ""),
            "description": d.get("description", ""),
            "status": "published",
        },
    )


def _video_deleted(d):
    VideoProjection.objects.filter(id=d["video_id"]).update(status="deleted")


def _comment_created(d):
    CommentProjection.objects.update_or_create(
        id=d["comment_id"],
        defaults={
            "video_id": d.get("video_id", ""),
            "user_id": d.get("user_id", ""),
            "text": d.get("text", ""),
            "active": True,
        },
    )


def _comment_deleted(d):
    CommentProjection.objects.filter(id=d["comment_id"]).update(active=False)


def _content_reported(d):
    Report.objects.get_or_create(
        target_id=d["video_id"],
        reporter_id=d.get("reporter_id", ""),
        reason=d.get("reason", ""),
        defaults={"target_type": "video"},
    )


_HANDLERS = {
    EventType.USER_REGISTERED.value: _user_registered,
    EventType.USER_DEACTIVATED.value: _user_deactivated,
    EventType.VIDEO_UPLOADED.value: _video_seen,
    EventType.VIDEO_PUBLISHED.value: _video_published,
    EventType.VIDEO_DELETED.value: _video_deleted,
    EventType.COMMENT_CREATED.value: _comment_created,
    EventType.COMMENT_DELETED.value: _comment_deleted,
    EventType.CONTENT_REPORTED.value: _content_reported,
}
