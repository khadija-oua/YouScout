FROM python:3.12-slim
WORKDIR /app

COPY libs/common /libs/common
RUN pip install --no-cache-dir /libs/common

COPY workers/video_processing/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY workers/video_processing/worker.py ./worker.py
CMD ["python", "worker.py"]
