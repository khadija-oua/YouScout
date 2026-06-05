"""Synchronous event publishing for the Django back-office.

Django is synchronous, so the back-office uses pika (blocking) rather than the
async EventBus in youscout_common — but it speaks the same topic exchange and the
same Event envelope, so the contract is identical.
"""
import logging

import pika
from django.conf import settings

from youscout_common.events import EXCHANGE_NAME, Event

logger = logging.getLogger("backoffice.events")


def publish_event(event_type: str, data: dict) -> None:
    try:
        params = pika.URLParameters(settings.RABBITMQ_URL)
        connection = pika.BlockingConnection(params)
        try:
            channel = connection.channel()
            channel.exchange_declare(exchange=EXCHANGE_NAME, exchange_type="topic", durable=True)
            event = Event(type=event_type, data=data)
            channel.basic_publish(
                exchange=EXCHANGE_NAME,
                routing_key=event_type,
                body=event.model_dump_json().encode(),
                properties=pika.BasicProperties(content_type="application/json", delivery_mode=2),
            )
            logger.info("published %s", event_type)
        finally:
            connection.close()
    except Exception as exc:  # never let a broker hiccup break an admin action
        logger.error("failed to publish %s: %s", event_type, exc)
