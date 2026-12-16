// PayPal webhook: settles payments the browser never confirmed (tab closed,
// network dropped, server action interrupted).
//
// Subscribe the webhook in the PayPal dashboard to:
//   - CHECKOUT.ORDER.APPROVED   (buyer approved; capture server-side)
//   - PAYMENT.CAPTURE.COMPLETED (money captured; make sure the order is paid)
// and set PAYPAL_WEBHOOK_ID to that webhook's ID.

import {
  verifyWebhookSignature,
  type PaypalWebhookEvent,
} from "@/src/lib/paypal";
import Prisma from "@/src/lib/prisma";
import { SaveNotification } from "@/src/lib/notification";
import { orderPagePath } from "@/src/lib/siteUrl";
import { Allstatus } from "@/src/types/order.type";
import { settlePaypalPayment } from "@/src/app/checkout/payment";

const SETTLE_EVENTS = new Set([
  "CHECKOUT.ORDER.APPROVED",
  "PAYMENT.CAPTURE.COMPLETED",
]);

const ALERT_EVENTS = new Set([
  "PAYMENT.CAPTURE.REFUNDED",
  "PAYMENT.CAPTURE.REVERSED",
  "PAYMENT.CAPTURE.DENIED",
  "PAYMENT.CAPTURE.PENDING",
  "CHECKOUT.ORDER.VOIDED",
  "CUSTOMER.DISPUTE.CREATED",
]);

/** The PayPal order ID an event refers to. */
const paypalOrderIdFromEvent = (event: PaypalWebhookEvent) =>
  event.event_type === "CHECKOUT.ORDER.APPROVED" ||
  event.event_type === "CHECKOUT.ORDER.VOIDED"
    ? event.resource?.id
    : event.resource?.supplementary_data?.related_ids?.order_id;

// 2xx tells PayPal to stop; anything else makes it retry for up to 3 days.
const ack = (body: Record<string, unknown> = { received: true }) =>
  Response.json(body, { status: 200 });

async function findOrderForEvent(
  event: PaypalWebhookEvent,
  paypalOrderId?: string,
) {
  if (paypalOrderId) {
    const byPaypalOrder = await Prisma.orders.findUnique({
      where: { paypalOrderId },
      select: { id: true, status: true, paypalOrderId: true },
    });
    if (byPaypalOrder) return byPaypalOrder;
  }

  const customId = event.resource?.custom_id;
  if (typeof customId === "string" && customId.trim()) {
    const byCustomId = await Prisma.orders.findUnique({
      where: { id: customId },
      select: { id: true, status: true, paypalOrderId: true },
    });
    if (byCustomId) return byCustomId;
  }

  const captureId = event.resource?.id;
  if (
    typeof captureId === "string" &&
    captureId.trim() &&
    event.event_type?.startsWith("PAYMENT.CAPTURE.")
  ) {
    return Prisma.orders.findUnique({
      where: { paypalCaptureId: captureId },
      select: { id: true, status: true, paypalOrderId: true },
    });
  }

  return null;
}

export async function POST(req: Request) {
  let event: PaypalWebhookEvent;
  try {
    event = (await req.json()) as PaypalWebhookEvent;
  } catch {
    return Response.json({ message: "Invalid body" }, { status: 400 });
  }

  if (!(await verifyWebhookSignature(req.headers, event))) {
    return Response.json({ message: "Invalid signature" }, { status: 401 });
  }

  const eventType = event.event_type;
  if (
    !eventType ||
    (!SETTLE_EVENTS.has(eventType) && !ALERT_EVENTS.has(eventType))
  ) {
    return ack({ ignored: true });
  }

  const paypalOrderId = paypalOrderIdFromEvent(event);

  try {
    if (ALERT_EVENTS.has(eventType)) {
      const order = await findOrderForEvent(event, paypalOrderId);
      console.error("[PayPal webhook] alert event", {
        eventId: event.id,
        eventType,
        orderId: order?.id,
        paypalOrderId,
        resourceId: event.resource?.id,
      });

      if (order) {
        await SaveNotification({
          type: "order",
          content: `PayPal alert (${eventType}) for order #${order.id}`,
          link: orderPagePath(order.id),
          checked: false,
        }).catch((err) =>
          console.error("[PayPal webhook] admin alert failed", err),
        );
      }

      return ack({ alerted: true });
    }

    const order = await findOrderForEvent(event, paypalOrderId);
    const resolvedPaypalOrderId = paypalOrderId ?? order?.paypalOrderId ?? undefined;

    if (!resolvedPaypalOrderId) {
      console.error("[PayPal webhook] event without order id", event.id);
      return ack({ ignored: true });
    }

    if (!order) {
      // A PayPal order this shop never bound to a checkout (or one replaced by
      // a newer attempt). Nothing to settle.
      console.warn("[PayPal webhook] unknown PayPal order", resolvedPaypalOrderId);
      return ack({ ignored: true });
    }

    if (order.status === Allstatus.paid) return ack();

    if (order.status !== Allstatus.unpaid) {
      // e.g. abandoned: stock was released, so don't capture. If the money was
      // already captured, this needs a manual refund.
      console.error("[PayPal webhook] order not payable", {
        orderId: order.id,
        status: order.status,
        paypalOrderId: resolvedPaypalOrderId,
        event: eventType,
      });
      // A completed capture means the buyer was charged for an order that
      // no longer holds stock: tell the admins so they can refund it.
      if (eventType === "PAYMENT.CAPTURE.COMPLETED") {
        await SaveNotification({
          type: "order",
          content: `Urgent: PayPal payment captured (${event.resource?.id ?? "unknown capture"}) for non-payable order #${order.id} (status: ${order.status}). Refund it in PayPal.`,
          link: orderPagePath(order.id),
          checked: false,
        }).catch((err) =>
          console.error("[PayPal webhook] admin alert failed", err),
        );
      }
      return ack({ ignored: true });
    }

    const result = await settlePaypalPayment(order.id, resolvedPaypalOrderId);

    // Transient failures (PayPal/DB unavailable): let PayPal retry.
    if (!result.success && (result.status ?? 500) >= 500) {
      return Response.json({ message: result.message }, { status: 500 });
    }
    if (!result.success) {
      console.error("[PayPal webhook] could not settle", {
        orderId: order.id,
        paypalOrderId: resolvedPaypalOrderId,
        result,
      });
    }
    return ack();
  } catch (error) {
    console.error("[PayPal webhook] error", error);
    return Response.json({ message: "Webhook failed" }, { status: 500 });
  }
}
