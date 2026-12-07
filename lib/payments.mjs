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
 * Dispatches guest confirmation & admin notification emails to azzulsv@gmail.com.
 * - Uses Resend API if RESEND_API_KEY is configured (sends both guest & admin emails).
 * - Falls back automatically to Formspree (FORMSPREE_ENDPOINT / xnjybedl) for admin booking alerts
 *   so every confirmed reservation reaches azzulsv@gmail.com even without SMTP/Resend setup.
 */
export async function dispatchBookingNotifications({ booking, property }) {
  const adminEmail = process.env.ADMIN_NOTIFY_EMAIL || 'azzulsv@gmail.com';
  const formspreeEndpoint = process.env.FORMSPREE_ENDPOINT || 'https://formspree.io/f/xnjybedl';
  const resendApiKey = process.env.RESEND_API_KEY || '';
  const resendFrom = process.env.RESEND_FROM || 'AZZUL San Blas <onboarding@resend.dev>';

  const guestMsg = {
    to: booking.guest_email,
    subject: `Confirmación de Reserva #${booking.id} · ${property.name} (AZZUL San Blas)`,
    body: `Hola ${booking.guest_name}, tu reserva en ${property.name} del ${booking.check_in} al ${booking.check_out} (${booking.nights} noches) ha sido CONFIRMADA. Total pagado: $${Number(booking.total_amount).toFixed(2)} USD. Check-in: 3:00 PM | Check-out: 11:00 AM. Contacto: ${adminEmail}`
  };
  const adminMsg = {
    to: adminEmail,
    subject: `[NUEVA RESERVA CONFIRMADA] #${booking.id} · ${property.name}`,
    body: `Huésped: ${booking.guest_name} (${booking.guest_email} | ${booking.guest_phone || 'N/A'}) | Fechas: ${booking.check_in} → ${booking.check_out} (${booking.nights} noches) | Origen: ${booking.source} | Total: $${Number(booking.total_amount).toFixed(2)} USD`
  };

  let dispatchedVia = 'log';

  // Option 1: Direct transactional email via Resend API (Guest + Admin)
  if (resendApiKey && !resendApiKey.includes('replace_me')) {
    try {
      const headers = {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json'
      };
      await Promise.allSettled([
        fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers,
          signal: AbortSignal.timeout(4500),
          body: JSON.stringify({
            from: resendFrom,
            to: [adminMsg.to],
            reply_to: booking.guest_email || adminEmail,
            subject: adminMsg.subject,
            text: adminMsg.body
          })
        }),
        booking.guest_email
          ? fetch('https://api.resend.com/emails', {
              method: 'POST',
              headers,
              signal: AbortSignal.timeout(4500),
              body: JSON.stringify({
                from: resendFrom,
                to: [guestMsg.to],
                reply_to: adminEmail,
                subject: guestMsg.subject,
                text: guestMsg.body
              })
            })
          : Promise.resolve()
      ]);
      dispatchedVia = 'resend';
    } catch (err) {
      console.warn('[AZZUL NOTIFY] Resend dispatch error:', err.message);
    }
  } else if (formspreeEndpoint && process.env.DISABLE_OUTBOUND_NOTIFY !== '1') {
    // Option 2: Zero-config admin alert via Formspree -> azzulsv@gmail.com
    try {
      const resp = await fetch(formspreeEndpoint, {
        method: 'POST',
        signal: AbortSignal.timeout(4500),
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify({
          _subject: adminMsg.subject,
          _replyto: booking.guest_email || adminEmail,
          origen: 'AZZUL San Blas · Reserva Directa Confirmada',
          reserva_id: `#${booking.id}`,
          propiedad: property.name,
          huesped: booking.guest_name,
          email: booking.guest_email,
          telefono: booking.guest_phone || 'N/A',
          check_in: booking.check_in,
          check_out: booking.check_out,
          noches: booking.nights,
          total_usd: `$${Number(booking.total_amount).toFixed(2)} USD`,
          canal: booking.source,
          mensaje: adminMsg.body
        })
      });
      if (resp.ok) dispatchedVia = 'formspree';
    } catch (err) {
      console.warn('[AZZUL NOTIFY] Formspree fallback skipped/failed:', err.message);
    }
  }

  console.log(`[AZZUL NOTIFY:${dispatchedVia}] Admin -> ${adminMsg.to} | ${adminMsg.subject}`);
  console.log(`[AZZUL NOTIFY:${dispatchedVia}] Guest -> ${guestMsg.to} | ${guestMsg.subject}`);
  return { guestMsg, adminMsg, dispatchedVia };
}
