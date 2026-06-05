"""Object storage access (ADR-005): media bytes go straight to object storage
via presigned URLs and never transit a service or the broker."""
import os
from datetime import timedelta

from minio import Minio

ENDPOINT = os.environ.get("MINIO_ENDPOINT", "minio:9000")
ACCESS_KEY = os.environ.get("MINIO_ACCESS_KEY", "minioadmin")
SECRET_KEY = os.environ.get("MINIO_SECRET_KEY", "minioadmin")
BUCKET = os.environ.get("MINIO_BUCKET", "youscout-media")

# The internal endpoint used to talk to MinIO (e.g. create the bucket). This is
# the Docker-internal host and is not reachable from a phone.
client = Minio(ENDPOINT, access_key=ACCESS_KEY, secret_key=SECRET_KEY, secure=False)

# A second client used ONLY to mint presigned URLs. Presigning is pure local
# computation — it never opens a connection — so this client can point at a
# publicly reachable hostname (e.g. an ngrok tunnel to port 9000) without that
# host being resolvable from inside the container. Defaults to the internal
# endpoint so the localhost demo path is unchanged.
# `or` (not a get-default) so an empty value — e.g. an unset passthrough in
# docker-compose — still falls back instead of pointing the client at "".
PUBLIC_ENDPOINT = os.environ.get("MINIO_PUBLIC_ENDPOINT") or ENDPOINT
PUBLIC_SECURE = (os.environ.get("MINIO_PUBLIC_SECURE") or "false").lower() == "true"

public_client = Minio(
    PUBLIC_ENDPOINT, access_key=ACCESS_KEY, secret_key=SECRET_KEY, secure=PUBLIC_SECURE
)


def ensure_bucket() -> None:
    if not client.bucket_exists(BUCKET):
        client.make_bucket(BUCKET)


def presigned_put(object_key: str) -> str:
    return public_client.presigned_put_object(BUCKET, object_key, expires=timedelta(hours=1))


def presigned_get(object_key: str) -> str:
    return public_client.presigned_get_object(BUCKET, object_key, expires=timedelta(days=1))
