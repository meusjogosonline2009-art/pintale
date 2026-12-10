import { createHmac, timingSafeEqual } from 'node:crypto';
import { Buffer } from 'node:buffer';

const definitions = [
  { id: 'livro-a4', name: 'Livro A4 avulso', priceCents: 1990, credits: 50, recurring: false, envKey: 'KIWIFY_A4' },
  { id: 'editor-kdp', name: 'Editor KDP', priceCents: 4990, credits: 140, recurring: true, envKey: 'KIWIFY_KDP' },
  { id: 'pacote-75-creditos', name: 'Pacote de 75 créditos', priceCents: 3990, credits: 75, recurring: false, envKey: 'KIWIFY_PACK75' },
];
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const error = (status, message) => Object.assign(new Error(message), { status });

function urlForCheckout(raw) {
  try {
    const url = new URL(raw);
    if (url.origin === 'https://pay.kiwify.com.br' && !url.username && !url.password && /^\/[A-Za-z0-9]+$/.test(url.pathname)) return url;
  } catch {
    // An incomplete offer must stay unavailable.
  }
  return null;
}

function signatureMatches(raw, secret, signature) {
  if (!/^[a-f0-9]{40}$/i.test(signature || '')) return false;
  const expected = createHmac('sha1', secret).update(raw).digest();
  return timingSafeEqual(expected, Buffer.from(signature, 'hex'));
}

export function createKiwify(env, rpc) {
  const secret = env.KIWIFY_WEBHOOK_TOKEN?.trim();
  const protectedUrl = /^[a-f0-9]{64}$/i.test(secret || '');
  const configured = definitions.map(def => ({
    ...def,
    productId: env[def.envKey + '_PRODUCT_ID']?.toLowerCase(),
    url: urlForCheckout(env[def.envKey + '_CHECKOUT_URL']),
    webhookToken: env[def.envKey + '_WEBHOOK_TOKEN']?.trim(),
  })).filter(offer => uuid.test(offer.productId || '') && offer.url);
  const offers = configured.filter((offer, index) =>
    configured.findIndex(other => other.productId === offer.productId) === index);
  const usesPerProductTokens = offers.some(offer => offer.webhookToken);
  const ready = offers.filter(offer => usesPerProductTokens ? protectedUrl && offer.webhookToken?.length >= 10 : secret?.length >= 24);
  const available = Boolean(ready.length);
  const selling = available && env.KIWIFY_ENABLE_CHECKOUT === 'true';
  const sellable = selling ? ready.filter(offer =>
    offer.id !== 'pacote-75-creditos' || env.KIWIFY_ENABLE_PACK75 === 'true') : [];

  async function checkout(user, offerId) {
    const offer = sellable.find(entry => entry.id === offerId);
    if (!offer) throw error(403, 'Esta oferta ainda está indisponível.');
    const email = typeof user.email === 'string' ? user.email.trim().toLowerCase() : '';
    if (!emailPattern.test(email)) throw error(409, 'Confira o e-mail da sua conta antes de comprar.');

    const result = await rpc('pintale_kiwify_checkout', { p_user: user.id, p_product: offer.productId, p_email: email });
    if (result === 'active') throw error(409, 'Você já tem uma assinatura Editor KDP. Gerencie-a pelo e-mail enviado pela Kiwify.');
    if (result !== 'ready') throw error(409, 'Confirme o e-mail da sua conta antes de abrir o checkout.');
    return { url: offer.url.href };
  }

  async function webhook(req, params) {
    if (!secret || secret.length < 24) throw error(503, 'Webhook ainda não configurado.');
    let signingToken = secret;
    let declaredOffer;
    if (usesPerProductTokens) {
      const key = params.get('key') || '';
      if (!protectedUrl || !/^[a-f0-9]{64}$/i.test(key) || !timingSafeEqual(Buffer.from(key, 'hex'), Buffer.from(secret, 'hex'))) {
        throw error(401, 'Assinatura inválida.');
      }
      declaredOffer = ready.find(offer => offer.id === params.get('offer'));
      if (!declaredOffer) throw error(401, 'Assinatura inválida.');
      signingToken = declaredOffer.webhookToken;
    }
    const raw = req.rawBody ?? req.body;
    if (!(typeof raw === 'string' || Buffer.isBuffer(raw)) || !signatureMatches(raw, signingToken, params.get('signature'))) {
      throw error(401, 'Assinatura inválida.');
    }

    let data;
    try { data = JSON.parse(raw.toString()); }
    catch { throw error(400, 'Notificação inválida.'); }
    const product = String(data?.Product?.product_id || '').toLowerCase();
    const offer = ready.find(entry => entry.productId === product);
    if (!offer || (declaredOffer && declaredOffer !== offer)) return { ok: true, processed: false };

    const event = data.webhook_event_type;
    const order = data.order_id;
    const subscription = data.subscription_id ?? data.Subscription?.id ?? null;
    if (offer.recurring && !uuid.test(subscription || '')) return { ok: true, processed: false };
    if (!offer.recurring && subscription) return { ok: true, processed: false };

    if (event === 'subscription_canceled') {
      await rpc('pintale_kiwify_cancelled', { p_product: product, p_subscription: subscription });
      return { ok: true, processed: true };
    }
    if (!uuid.test(order || '')) return { ok: true, processed: false };
    if ((event === 'order_refunded' && data.order_status === 'refunded') ||
        (event === 'chargeback' && data.order_status === 'chargedback')) {
      await rpc('pintale_kiwify_refund', { p_order: order, p_product: product, p_subscription: subscription });
      return { ok: true, processed: true };
    }
    if (!['order_approved', 'subscription_renewed'].includes(event) || data.order_status !== 'paid') {
      return { ok: true, processed: false };
    }

    const amount = data.Commissions?.product_base_price ?? data.Commissions?.charge_amount;
    const currency = data.Commissions?.product_base_price_currency ?? data.Commissions?.currency;
    if (!/^\d+$/.test(String(amount)) || Number(amount) !== offer.priceCents || currency !== 'BRL') {
      return { ok: true, processed: false };
    }
    const email = typeof data.Customer?.email === 'string' ? data.Customer.email.trim().toLowerCase() : '';
    if (!emailPattern.test(email) || email.length > 254) return { ok: true, processed: false };
    const result = await rpc('pintale_kiwify_paid', {
      p_order: order, p_product: product, p_subscription: subscription,
      p_email: email, p_amount: offer.priceCents, p_credits: offer.credits,
    });
    if (result === 'unmatched') throw error(409, 'Compra sem conta Pintalê vinculada.');
    return { ok: true, processed: result === 'credited' };
  }

  return {
    checkout,
    webhook,
    offers: () => sellable.map(({ id, name, priceCents, credits, recurring }) => ({ id, name, price: priceCents / 100, credits, recurring })),
    available,
  };
}