import logging
import time

import pika
from django.conf import settings
from django.core.management.base import BaseCommand

from youscout_common.events import EXCHANGE_NAME, Event

from backoffice import projections

logger = logging.getLogger("backoffice.consumer")

ROUTING_KEYS = [
    "user.registered",
    "user.deactivated",
    "video.uploaded",
    "video.published",
    "video.deleted",
    "comment.created",
    "comment.deleted",
    "content.reported",
]
QUEUE = "backoffice.projection"


class Command(BaseCommand):
    help = "Consume domain events and build the back-office read models."

    def handle(self, *args, **options):
        connection = self._connect()
        channel = connection.channel()
        channel.exchange_declare(exchange=EXCHANGE_NAME, exchange_type="topic", durable=True)
        channel.queue_declare(queue=QUEUE, durable=True)
        for key in ROUTING_KEYS:
            channel.queue_bind(queue=QUEUE, exchange=EXCHANGE_NAME, routing_key=key)

        def callback(ch, method, properties, body):
            try:
                event = Event.model_validate_json(body.decode())
                projections.apply(event)
            except Exception as exc:
                logger.error("failed to apply event: %s", exc)
            ch.basic_ack(delivery_tag=method.delivery_tag)

        channel.basic_qos(prefetch_count=10)
        channel.basic_consume(queue=QUEUE, on_message_callback=callback)
        self.stdout.write("back-office consumer ready")
        channel.start_consuming()

    def _connect(self, retries: int = 15, delay: float = 3.0):
        params = pika.URLParameters(settings.RABBITMQ_URL)
        for attempt in range(1, retries + 1):
            try:
                return pika.BlockingConnection(params)
            except Exception as exc:
                logger.warning("broker connect failed (%s/%s): %s", attempt, retries, exc)
                time.sleep(delay)
        raise RuntimeError("could not connect to broker")
