import { createHandler } from './core.mjs';
const liveSite = 'https://pintale-demo.pristineladle.chatgpt.site';
const localStudio = 'http://127.0.0.1:3233';
const buyerId = Deno.env.get('PINTALE_QA_BUYER_ID') ?? '';
const hasBuyer = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(buyerId);
const handle = createHandler({
  SUPABASE_URL: Deno.env.get('SUPABASE_URL'),
  SUPABASE_PUBLISHABLE_KEY: Deno.env.get('SUPABASE_ANON_KEY'),
  SUPABASE_SERVICE_ROLE_KEY: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),
  OPENAI_API_KEY: hasBuyer ? Deno.env.get('OPENAI_API_KEY') : undefined,
  OPENAI_IMAGE_MODEL: Deno.env.get('OPENAI_IMAGE_MODEL'),
  OPENAI_TEXT_MODEL: Deno.env.get('OPENAI_TEXT_MODEL'),
  ENABLE_BILLING: hasBuyer ? 'true' : 'false',
  TEST_BUYER_ID: buyerId,
  MP_ACCESS_TOKEN: Deno.env.get('PINTALE_QA_MP_ACCESS_TOKEN'),
  MP_WEBHOOK_SECRET: Deno.env.get('PINTALE_QA_MP_WEBHOOK_SECRET'),
  MONTHLY_PRICE_CENTS: '1000',
  MONTHLY_CREDITS: '36',
  APP_URL: liveSite
});
Deno.serve(async (request)=>{
  const headers = new Headers({
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
    'Vary': 'Origin'
  });
  const json = (data, status)=>new Response(JSON.stringify(data), {
      status,
      headers
    });
  const origin = request.headers.get('origin');
  if (origin && origin !== localStudio) return json({
    error: 'Origem não autorizada.'
  }, 403);
  if (origin === localStudio) {
    headers.set('Access-Control-Allow-Origin', localStudio);
    headers.set('Access-Control-Allow-Headers', 'authorization, content-type');
    headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  }
  if (request.method === 'OPTIONS') return new Response(null, {
    status: 204,
    headers
  });
  if (request.method !== 'POST') return json({
    error: 'Método inválido.'
  }, 405);
  const reader = request.body?.getReader();
  const decoder = new TextDecoder();
  let raw = '';
  let size = 0;
  if (reader) {
    for(;;){
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 500000) {
        await reader.cancel();
        return json({
          error: 'Solicitação muito grande.'
        }, 413);
      }
      raw += decoder.decode(value, {
        stream: true
      });
    }
    raw += decoder.decode();
  }
  let body;
  try {
    body = JSON.parse(raw || '{}');
  } catch  {
    return json({
      error: 'JSON inválido.'
    }, 400);
  }
  const webhook = new URL(request.url).searchParams.get('webhook') === 'mp';
  if (!webhook && body?.action !== 'config' && !hasBuyer) return json({
    error: 'Comprador de teste ainda não configurado.'
  }, 503);
  if (!webhook && body?.action === 'signup') return json({
    error: 'Use a conta de teste autorizada.'
  }, 403);
  let status = 200;
  return handle({
    method: request.method,
    url: request.url,
    headers: Object.fromEntries(request.headers),
    body
  }, {
    setHeader (name, value) {
      headers.set(name, value);
    },
    status (code) {
      status = code;
      return this;
    },
    json (payload) {
      if (body?.action === 'login' && payload.session?.user?.id !== buyerId) {
        return json({
          error: 'Use a conta de teste autorizada.'
        }, 403);
      }
      return json(payload, status);
    }
  });
});
