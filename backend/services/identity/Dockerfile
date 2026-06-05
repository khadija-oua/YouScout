FROM python:3.12-slim
WORKDIR /app

# Shared library first (better layer caching)
COPY libs/common /libs/common
RUN pip install --no-cache-dir /libs/common

COPY services/identity/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY services/identity/app ./app
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
