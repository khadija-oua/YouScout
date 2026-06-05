FROM python:3.12-slim
WORKDIR /app

# Shared library (Event envelope, EventType, exchange name)
COPY libs/common /libs/common
RUN pip install --no-cache-dir /libs/common

COPY services/admin/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY services/admin/admin_site ./admin_site
WORKDIR /app/admin_site
EXPOSE 8000
