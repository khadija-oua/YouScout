from django.http import HttpResponse

from .models import CommentProjection, Report, Skill, UserProjection, VideoProjection


def dashboard(request):
    stats = {
        "Users": UserProjection.objects.count(),
        "Active users": UserProjection.objects.filter(active=True).count(),
        "Videos": VideoProjection.objects.count(),
        "Published videos": VideoProjection.objects.filter(status="published").count(),
        "Comments": CommentProjection.objects.count(),
        "Open reports": Report.objects.filter(resolved=False).count(),
        "Skills": Skill.objects.count(),
    }
    rows = "".join(
        f"<tr><td style='padding:8px 24px 8px 0'>{k}</td>"
        f"<td style='font-weight:600'>{v}</td></tr>"
        for k, v in stats.items()
    )
    html = f"""<!doctype html><html><head><meta charset='utf-8'>
    <title>YouScout — Dashboard</title></head>
    <body style='font-family:system-ui,sans-serif;padding:40px;max-width:480px;margin:auto'>
    <h1 style='color:#0b66c3'>YouScout — Platform dashboard</h1>
    <table>{rows}</table>
    <p style='margin-top:24px'><a href='admin/'>Go to back-office &rarr;</a></p>
    </body></html>"""
    return HttpResponse(html)
