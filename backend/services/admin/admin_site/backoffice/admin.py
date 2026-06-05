from django.contrib import admin

from youscout_common.events import EventType

from .events import publish_event
from .models import CommentProjection, Report, Skill, UserProjection, VideoProjection


@admin.register(UserProjection)
class UserAdmin(admin.ModelAdmin):
    list_display = ("display_name", "email", "active", "created_at")
    list_filter = ("active",)
    search_fields = ("email", "display_name", "id")
    actions = ("deactivate",)

    @admin.action(description="Deactivate selected users")
    def deactivate(self, request, queryset):
        for user in queryset:
            user.active = False
            user.save()
            publish_event(EventType.USER_DEACTIVATED.value, {"user_id": user.id})
        self.message_user(request, f"{queryset.count()} user(s) deactivated.")


@admin.register(VideoProjection)
class VideoAdmin(admin.ModelAdmin):
    list_display = ("description", "owner_id", "status", "created_at")
    list_filter = ("status",)
    search_fields = ("id", "owner_id", "description")
    actions = ("deactivate",)

    @admin.action(description="Deactivate selected videos")
    def deactivate(self, request, queryset):
        for video in queryset:
            video.status = "deactivated"
            video.save()
            publish_event(EventType.VIDEO_DEACTIVATED.value, {"video_id": video.id})
        self.message_user(request, f"{queryset.count()} video(s) deactivated.")


@admin.register(CommentProjection)
class CommentAdmin(admin.ModelAdmin):
    list_display = ("text", "user_id", "video_id", "active", "created_at")
    list_filter = ("active",)
    search_fields = ("id", "user_id", "video_id", "text")
    actions = ("deactivate",)

    @admin.action(description="Deactivate selected comments")
    def deactivate(self, request, queryset):
        for comment in queryset:
            comment.active = False
            comment.save()
            publish_event(EventType.COMMENT_DEACTIVATED.value, {"comment_id": comment.id})
        self.message_user(request, f"{queryset.count()} comment(s) deactivated.")


@admin.register(Report)
class ReportAdmin(admin.ModelAdmin):
    list_display = ("target_type", "target_id", "reason", "reporter_id", "resolved", "created_at")
    list_filter = ("target_type", "resolved")
    search_fields = ("target_id", "reporter_id", "reason")


@admin.register(Skill)
class SkillAdmin(admin.ModelAdmin):
    list_display = ("name", "active", "created_at")
    list_filter = ("active",)
    search_fields = ("name",)

    def save_model(self, request, obj, form, change):
        super().save_model(request, obj, form, change)
        publish_event(EventType.SKILL_UPDATED.value, {"skill_id": obj.id, "name": obj.name, "active": obj.active})
