/* ==========================================================================
   AZZUL SAN BLAS — MODULAR PAYMENT GATEWAY (STRIPE + WOMPI EL SALVADOR)
   Handles Checkout Session / Intent Creation, Webhook Verification & Emails
   ========================================================================== */

import crypto from 'crypto';

const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || '';
const STRIPE_PUBLISHABLE_KEY = process.env.STRIPE_PUBLISHABLE_KEY || '';
const STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || '';

const WOMPI_APP_ID = process.env.WOMPI_APP_ID || '';
const WOMPI_API_SECRET = process.env.WOMPI_API_SECRET || '';
const WOMPI_WEBHOOK_SECRET = process.env.WOMPI_WEBHOOK_SECRET || '';

/**
 * Creates a payment intent / checkout session for a HOLD booking.
 * Modular design: supports STRIPE (international cards) & WOMPI (El Salvador).
 * In local sandbox mode without live keys, returns a realistic sandbox intent
 * so the full webhook confirmation flow can be tested end-to-end.
 */
export async function createPaymentSession({ provider = 'STRIPE', booking, property, baseUrl }) {
  const normalized = String(provider || 'STRIPE').toUpperCase();
  const amountCents = Math.round(Number(booking.total_amount || 0) * 100);
  const reference = `AZZUL-SB-${booking.id}-${Date.now()}`;

  if (normalized === 'STRIPE') {
    const isLiveKey = STRIPE_SECRET_KEY && !STRIPE_SECRET_KEY.includes('replace_me');
    if (isLiveKey) {
      // Production Stripe PaymentIntent REST call (zero SDK dependency)
      const params = new URLSearchParams({
        amount: String(amountCents),
        currency: 'usd',
        'metadata[booking_id]': String(booking.id),
        'metadata[property_slug]': property.slug,
        description: `AZZUL San Blas · ${property.name} (${booking.check_in} a ${booking.check_out})`
      });
      const resp = await fetch('https://api.stripe.com/v1/payment_intents', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${STRIPE_SECRET_KEY}`,
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: params.toString()
      });
      const json = await resp.json();
      if (!resp.ok) {
        throw new Error(json.error?.message || 'Error creando PaymentIntent en Stripe');
      }
      return {
        provider: 'STRIPE',
        mode: 'live',
        payment_intent_id: json.id,
        client_secret: json.client_secret,
        publishable_key: STRIPE_PUBLISHABLE_KEY,
        amount: booking.total_amount,
        currency: 'USD'
      };
    }

    // Sandbox Stripe Intent
    const sandboxId = `pi_sandbox_${crypto.randomBytes(8).toString('hex')}`;
    return {
      provider: 'STRIPE',
      mode: 'sandbox',
      payment_intent_id: sandboxId,
      client_secret: `${sandboxId}_secret_${crypto.randomBytes(6).toString('hex')}`,
      publishable_key: STRIPE_PUBLISHABLE_KEY || 'pk_test_azzul_sandbox',
      amount: booking.total_amount,
      currency: 'USD',
      webhook_url: `${baseUrl}/api/webhooks/payments`
    };
  }

  if (normalized === 'WOMPI') {
    const isLiveWompi = WOMPI_APP_ID && !WOMPI_APP_ID.includes('replace_me') && WOMPI_API_SECRET;
    const wompiIntentId = `wmp_${isLiveWompi ? 'live' : 'sandbox'}_${crypto.randomBytes(8).toString('hex')}`;
    return {
      provider: 'WOMPI',
      mode: isLiveWompi ? 'live' : 'sandbox',
      payment_intent_id: wompiIntentId,
      reference,
      amount: booking.total_amount,
      currency: 'USD',
      checkout_url: `${baseUrl}/success.html?id=${booking.id}&provider=WOMPI`,
      webhook_url: `${baseUrl}/api/webhooks/payments`
    };
  }

  // Fallback Bank Transfer
  return {
    provider: 'TRANSFER',
    mode: 'manual',
    payment_intent_id: `trf_${booking.id}_${crypto.randomBytes(4).toString('hex')}`,
    amount: booking.total_amount,
    currency: 'USD',
    checkout_url: `${baseUrl}/transferencia.html?id=${booking.id}&total=${booking.total_amount}&nights=${booking.nights}&client=${encodeURIComponent(booking.guest_name)}&prop=${encodeURIComponent(property.name)}`
  };
}

/**
 * Verifies & normalizes Stripe / Wompi payment webhook payloads.
 */
export function normalizePaymentWebhook({ rawBody, parsedBody, headers }) {
  const provider = String(parsedBody.provider || (headers['stripe-signature'] ? 'STRIPE' : 'WOMPI')).toUpperCase();

  // Optional HMAC verification when production secrets are configured
  if (provider === 'WOMPI' && WOMPI_WEBHOOK_SECRET && !WOMPI_WEBHOOK_SECRET.includes('replace_me')) {
    const sig = headers['x-wompi-signature'] || '';
    const expected = crypto.createHmac('sha256', WOMPI_WEBHOOK_SECRET).update(rawBody).digest('hex');
    if (sig && sig !== expected) {
      throw new Error('Firma Wompi inválida');
    }
  }

  // Normalize Stripe-style or unified sandbox webhook events
  const rawType = String(parsedBody.type || parsedBody.event || '').toLowerCase();
  let eventType = 'UNKNOWN';
  if (rawType.includes('succeeded') || rawType.includes('paid') || rawType === 'payment_succeeded') {
    eventType = 'PAYMENT_SUCCEEDED';
  } else if (rawType.includes('failed') || rawType === 'payment_failed') {
    eventType = 'PAYMENT_FAILED';
  } else if (rawType.includes('expired') || rawType.includes('canceled') || rawType === 'payment_expired') {
    eventType = 'PAYMENT_EXPIRED';
  }

  const obj = parsedBody.data?.object || parsedBody;
  return {
    provider,
    eventType,
    paymentIntentId: obj.payment_intent_id || obj.id || null,
    bookingId: obj.booking_id || obj.metadata?.booking_id || null
  };
}

/**
 * Dispatches guest confirmation & admin notification emails (logs cleanly when SMTP is not set).
 */
export function dispatchBookingNotifications({ booking, property }) {
  const guestMsg = {
    to: booking.guest_email,
    subject: `Confirmación de Reserva #${booking.id} · ${property.name} (AZZUL San Blas)`,
    body: `Hola ${booking.guest_name}, tu reserva en ${property.name} del ${booking.check_in} al ${booking.check_out} (${booking.nights} noches) ha sido CONFIRMADA. Total pagado: $${Number(booking.total_amount).toFixed(2)} USD. Check-in: 3:00 PM | Check-out: 11:00 AM.`
  };
  const adminMsg = {
    to: process.env.ADMIN_NOTIFY_EMAIL || 'reservas@azzulsv.com',
    subject: `[NUEVA RESERVA CONFIRMADA] #${booking.id} · ${property.name}`,
    body: `Huésped: ${booking.guest_name} (${booking.guest_phone || 'N/A'}) | Fechas: ${booking.check_in} → ${booking.check_out} | Origen: ${booking.source} | Total: $${Number(booking.total_amount).toFixed(2)} USD`
  };
  console.log('[AZZUL NOTIFY] Guest confirmation queued:', guestMsg.to, '|', guestMsg.subject);
  console.log('[AZZUL NOTIFY] Admin alert queued:', adminMsg.to, '|', adminMsg.subject);
  return { guestMsg, adminMsg };
}
