import { createHandler } from './core.mjs';
import { Buffer } from 'node:buffer';
const siteOrigin = 'https://meusjogosonline2009-art.github.io';
const env = {
  SUPABASE_URL: Deno.env.get('SUPABASE_URL'),
  SUPABASE_PUBLISHABLE_KEY: Deno.env.get('SUPABASE_ANON_KEY'),
  SUPABASE_SERVICE_ROLE_KEY: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),
  OPENAI_API_KEY: Deno.env.get('OPENAI_API_KEY'),
  OPENAI_TEXT_MODEL: Deno.env.get('OPENAI_TEXT_MODEL'),
  OPENAI_IMAGE_MODEL: Deno.env.get('OPENAI_IMAGE_MODEL'),
  OPENAI_PRINT_IMAGE_MODEL: Deno.env.get('OPENAI_PRINT_IMAGE_MODEL'),
  OPENAI_VISION_MODEL: Deno.env.get('OPENAI_VISION_MODEL'),
  ADMIN_USER_ID: Deno.env.get('ADMIN_USER_ID'),
  ENABLE_BILLING: Deno.env.get('PINTALE_ENABLE_BILLING') ?? 'false',
  APP_URL: Deno.env.get('APP_URL') ?? siteOrigin,
  MP_ACCESS_TOKEN: Deno.env.get('MP_ACCESS_TOKEN'),
  MP_WEBHOOK_SECRET: Deno.env.get('MP_WEBHOOK_SECRET'),
  MONTHLY_PRICE_CENTS: Deno.env.get('MONTHLY_PRICE_CENTS'),
  MONTHLY_CREDITS: Deno.env.get('MONTHLY_CREDITS'),
  KIWIFY_WEBHOOK_TOKEN: Deno.env.get('PINTALE_KIWIFY_WEBHOOK_TOKEN'),
  KIWIFY_ENABLE_CHECKOUT: Deno.env.get('PINTALE_KIWIFY_ENABLE_CHECKOUT'),
  KIWIFY_A4_PRODUCT_ID: Deno.env.get('PINTALE_KIWIFY_A4_PRODUCT_ID'),
  KIWIFY_A4_CHECKOUT_URL: Deno.env.get('PINTALE_KIWIFY_A4_CHECKOUT_URL'),
  KIWIFY_A4_WEBHOOK_TOKEN: Deno.env.get('PINTALE_KIWIFY_A4_WEBHOOK_TOKEN'),
  KIWIFY_KDP_PRODUCT_ID: Deno.env.get('PINTALE_KIWIFY_KDP_PRODUCT_ID'),
  KIWIFY_KDP_CHECKOUT_URL: Deno.env.get('PINTALE_KIWIFY_KDP_CHECKOUT_URL'),
  KIWIFY_KDP_WEBHOOK_TOKEN: Deno.env.get('PINTALE_KIWIFY_KDP_WEBHOOK_TOKEN'),
  KIWIFY_ENABLE_PACK75: Deno.env.get('PINTALE_KIWIFY_ENABLE_PACK75'),
  KIWIFY_PACK75_PRODUCT_ID: Deno.env.get('PINTALE_KIWIFY_PACK75_PRODUCT_ID'),
  KIWIFY_PACK75_CHECKOUT_URL: Deno.env.get('PINTALE_KIWIFY_PACK75_CHECKOUT_URL'),
  KIWIFY_PACK75_WEBHOOK_TOKEN: Deno.env.get('PINTALE_KIWIFY_PACK75_WEBHOOK_TOKEN')
};
const handle = createHandler(env);
Deno.serve(async (request)=>{
  const origin = request.headers.get('origin');
  const headers = new Headers({
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
    'Vary': 'Origin'
  });
  const json = (payload, status)=>new Response(JSON.stringify(payload), {
      status,
      headers
    });
  if (origin && origin !== siteOrigin) {
    return json({
      error: 'Origem não autorizada.'
    }, 403);
  }
  if (origin === siteOrigin) {
    headers.set('Access-Control-Allow-Origin', siteOrigin);
    headers.set('Access-Control-Allow-Headers', 'authorization, content-type');
    headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  }
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers
    });
  }
  if (request.method !== 'POST') {
    return json({
      error: 'Método inválido.'
    }, 405);
  }
  const reader = request.body?.getReader();
  let bytes = 0;
  const chunks = [];
  if (reader) {
    while(true){
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 500_000) {
        await reader.cancel();
        return json({
          error: 'Solicitação muito grande.'
        }, 413);
      }
      chunks.push(value);
    }
  }
  let status = 200;
  const rawBody = Buffer.concat(chunks);
  return handle({
    method: request.method,
    url: request.url,
    headers: Object.fromEntries(request.headers),
    body: rawBody.toString('utf8'),
    rawBody
  }, {
    setHeader (name, value) {
      headers.set(name, value);
    },
    status (value) {
      status = value;
      return this;
    },
    json (payload) {
      return json(payload, status);
    }
  });
});
