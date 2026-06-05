from django.db import models


class UserProjection(models.Model):
    """Read model of accounts, built from Identity events."""

    id = models.CharField(primary_key=True, max_length=64)
    email = models.EmailField(blank=True)
    display_name = models.CharField(max_length=120, blank=True)
    active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.display_name} <{self.email}>"


class VideoProjection(models.Model):
    """Read model of videos, built from Content events."""

    id = models.CharField(primary_key=True, max_length=64)
    owner_id = models.CharField(max_length=64, db_index=True)
    description = models.CharField(max_length=500, blank=True)
    status = models.CharField(max_length=20, default="uploaded")
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.description or self.id


class CommentProjection(models.Model):
    """Read model of comments, built from Engagement events."""

    id = models.CharField(primary_key=True, max_length=64)
    video_id = models.CharField(max_length=64, db_index=True)
    user_id = models.CharField(max_length=64, db_index=True)
    text = models.CharField(max_length=1000)
    active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.text[:50]


class Report(models.Model):
    """Reports raised against content, built from Moderation/Engagement events."""

    target_type = models.CharField(max_length=20, default="video")
    target_id = models.CharField(max_length=64, db_index=True)
    reporter_id = models.CharField(max_length=64)
    reason = models.CharField(max_length=500)
    resolved = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.target_type}:{self.target_id} — {self.reason[:40]}"


class Skill(models.Model):
    """Skill catalogue — owned by the back-office. Changes emit skill.updated."""

    name = models.CharField(max_length=80, unique=True)
    active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name
