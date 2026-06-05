from django.contrib import admin
from django.urls import path

from backoffice.views import dashboard

admin.site.site_header = "YouScout Back-office"
admin.site.site_title = "YouScout Back-office"
admin.site.index_title = "Administration"

urlpatterns = [
    path("dashboard/", dashboard, name="dashboard"),
    path("admin/", admin.site.urls),
]
