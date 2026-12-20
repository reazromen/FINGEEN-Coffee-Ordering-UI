import http from 'node:http';
import {
  createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual,
} from 'node:crypto';
import pg from 'pg';

const { Pool } = pg;
const required = (name) => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
};

const pool = new Pool({ connectionString: required('DATABASE_URL'), max: 8 });
const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT || 18124);
const PUBLIC_ORIGIN_URL = new URL(required('VENDING_PUBLIC_ORIGIN'));
if (PUBLIC_ORIGIN_URL.protocol !== 'https:') throw new Error('VENDING_PUBLIC_ORIGIN must use HTTPS');
const PUBLIC_ORIGIN = PUBLIC_ORIGIN_URL.origin;
const RETURN_URL = new URL(required('VENDING_RETURN_URL'));
if (RETURN_URL.origin !== PUBLIC_ORIGIN || RETURN_URL.protocol !== 'https:') {
  throw new Error('VENDING_RETURN_URL must be an HTTPS URL on VENDING_PUBLIC_ORIGIN');
}
const API_PATH = '/vending-api';
const TOKEN_KEY = createHash('sha256').update(required('TOKEN_ENCRYPTION_KEY')).digest();
const BKASH_ENV = process.env.BKASH_ENV || 'sandbox';
if (!['sandbox', 'production'].includes(BKASH_ENV)) throw new Error('BKASH_ENV must be sandbox or production');
const BKASH_ROOT = BKASH_ENV === 'production'
  ? 'https://tokenized.pay.bka.sh/v2/tokenized-checkout'
  : 'https://tokenized.sandbox.bka.sh/v2/tokenized-checkout';
const BKASH = {
  username: required('BKASH_USERNAME'),
  password: required('BKASH_PASSWORD'),
  appKey: required('BKASH_APP_KEY'),
  appSecret: required('BKASH_APP_SECRET'),
};
const CATALOG = {
  'classic-ice': { name: 'Classic Iced Coffee', regular: 150 },
  'choco-ice': { name: 'Iced Chocolate Coffee', regular: 190 },
  'vanilla-latte': { name: 'Vanilla Cream Latte', regular: 180 },
  'black-hot': { name: 'Classic Hot Coffee', regular: 120 },
  mocha: { name: 'Mocha Cloud', regular: 200 },
  'cold-brew': { name: 'Bold Cold Brew', regular: 170 },
};
const rateBuckets = new Map();
let tokenPromise = null;

function encrypt(value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', TOKEN_KEY, iv);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString('base64url')).join('.');
}
function decrypt(value) {
  const [ivText, tagText, ciphertextText] = value.split('.');
  if (!ivText || !tagText || !ciphertextText) throw new Error('Stored bKash token state is invalid');
  const decipher = createDecipheriv('aes-256-gcm', TOKEN_KEY, Buffer.from(ivText, 'base64url'));
  decipher.setAuthTag(Buffer.from(tagText, 'base64url'));
  const plain = Buffer.concat([
    decipher.update(Buffer.from(ciphertextText, 'base64url')),
    decipher.final(),
  ]).toString('utf8');
  return JSON.parse(plain);
}

async function providerRequest(path, body, extraHeaders = {}) {
  const response = await fetch(BKASH_ROOT + path, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...extraHeaders },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || (data.statusCode && data.statusCode !== '0000')) {
    const message = data.statusMessage || data.errorMessageEn || 'bKash API request failed';
    throw new Error(message);
  }
  return data;
}

async function loadTokenState() {
  const result = await pool.query(
    'SELECT encrypted_token_state, access_expires_at FROM vending_gateway_tokens WHERE provider = $1',
    ['bkash'],
  );
  if (!result.rowCount) return null;
  return {
    ...decrypt(result.rows[0].encrypted_token_state),
    expiresAt: new Date(result.rows[0].access_expires_at).getTime(),
  };
}

async function saveTokenState(state) {
  const expiresAt = new Date(state.expiresAt);
  await pool.query(
    `INSERT INTO vending_gateway_tokens (provider, encrypted_token_state, access_expires_at, updated_at)
     VALUES ('bkash', $1, $2, now())
     ON CONFLICT (provider) DO UPDATE SET
       encrypted_token_state = EXCLUDED.encrypted_token_state,
       access_expires_at = EXCLUDED.access_expires_at,
       updated_at = now()`,
    [encrypt({ idToken: state.idToken, refreshToken: state.refreshToken }), expiresAt],
  );
}

async function issueToken() {
  const state = await loadTokenState();
  const now = Date.now();
  if (state?.idToken && state.expiresAt > now + 120_000) return state.idToken;

  const commonHeaders = { username: BKASH.username, password: BKASH.password };
  const body = {
    app_key: BKASH.appKey,
    app_secret: BKASH.appSecret,
    ...(state?.refreshToken ? { refresh_token: state.refreshToken } : {}),
  };
  const path = state?.refreshToken ? '/auth/refresh-token' : '/auth/grant-token';
  const tokenResponse = await providerRequest(path, body, commonHeaders);
  if (!tokenResponse.id_token || !tokenResponse.refresh_token) {
    throw new Error('bKash returned an incomplete authentication response');
  }
  const expiresIn = Math.max(300, Number(tokenResponse.expires_in || 3600));
  await saveTokenState({
    idToken: tokenResponse.id_token,
    refreshToken: tokenResponse.refresh_token,
    expiresAt: now + expiresIn * 1000,
  });
  return tokenResponse.id_token;
}

async function bkash(path, body) {
  if (!tokenPromise) {
    tokenPromise = issueToken().finally(() => { tokenPromise = null; });
  }
  const token = await tokenPromise;
  const response = await fetch(BKASH_ROOT + path, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: token,
      'X-App-Key': BKASH.appKey,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || (data.statusCode && data.statusCode !== '0000')) {
    throw new Error(data.errorMessageEn || data.statusMessage || 'bKash payment request failed');
  }
  return data;
}

function normalizeItems(input) {
  if (!Array.isArray(input) || input.length < 1 || input.length > 20) {
    throw new Error('Your bag is empty or contains too many items.');
  }
  return input.map((item) => {
    const product = CATALOG[item?.id];
    const qty = Number(item?.qty);
    const size = item?.size === 'Large' ? 'Large' : 'Regular';
    const sugar = ['No sugar', 'Less', 'Regular', 'Extra'].includes(item?.sugar) ? item.sugar : 'Regular';
    const creamer = Boolean(item?.creamer);
    if (!product || !Number.isInteger(qty) || qty < 1 || qty > 10) {
      throw new Error('One of the selected drinks is not available.');
    }
    const unitPrice = product.regular + (size === 'Large' ? 30 : 0);
    return {
      id: item.id, name: product.name, size, sugar, creamer, qty, unitPrice,
      lineTotal: Number((unitPrice * qty).toFixed(2)),
    };
  });
}

function allowCreatePayment(ip) {
  const now = Date.now();
  const bucket = rateBuckets.get(ip) || { startedAt: now, count: 0 };
  if (now - bucket.startedAt > 10 * 60 * 1000) {
    bucket.startedAt = now;
    bucket.count = 0;
  }
  bucket.count += 1;
  rateBuckets.set(ip, bucket);
  return bucket.count <= 8;
}

async function readJson(request, maxBytes = 32_000) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxBytes) throw new Error('Request body is too large.');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

function sendJson(response, status, value) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(JSON.stringify(value));
}

function redirectToOrder(response, orderId) {
  const target = new URL(RETURN_URL);
  target.searchParams.set('order', orderId);
  response.writeHead(303, { Location: target.href, 'Cache-Control': 'no-store' });
  response.end();
}

async function createBkashPayment(request, response) {
  // Trust Cloudflare's client address only because this service must remain loopback-only behind Caddy/Cloudflare.
  const forwardedIp = request.headers['cf-connecting-ip'] || request.headers['x-forwarded-for'];
  const ip = (forwardedIp ? String(forwardedIp).split(',')[0].trim() : request.socket.remoteAddress) || 'unknown';
  if (!allowCreatePayment(ip)) return sendJson(response, 429, { message: 'Too many payment attempts. Please try again shortly.' });
  const input = await readJson(request);
  const items = normalizeItems(input.items);
  const total = Number(items.reduce((sum, item) => sum + item.lineTotal, 0).toFixed(2));
  if (total <= 0 || total > 10_000) return sendJson(response, 400, { message: 'Order amount is outside the allowed range.' });

  const id = cryptoRandomUUID();
  const publicOrderId = 'FG-' + randomBytes(7).toString('hex').toUpperCase();
  const invoice = publicOrderId;
  await pool.query(
    `INSERT INTO vending_orders
       (id, public_order_id, items, total_amount, payment_method, payment_status, order_status, merchant_invoice_number)
     VALUES ($1, $2, $3::jsonb, $4, 'bkash', 'pending', 'awaiting_payment', $2)`,
    [id, publicOrderId, JSON.stringify(items), total],
  );

  try {
    const result = await bkash('/payment/create', {
      payerReference: publicOrderId,
      callbackURL: PUBLIC_ORIGIN + API_PATH + '/payments/bkash/callback',
      amount: total.toFixed(2),
      currency: 'BDT',
      intent: 'sale',
      merchantInvoiceNumber: invoice,
    });
    if (!result.paymentId || !result.bKashURL) throw new Error('bKash did not return a checkout URL.');
    const checkoutUrl = new URL(result.bKashURL);
    if (checkoutUrl.protocol !== 'https:' || !checkoutUrl.hostname.toLowerCase().endsWith('bkash.com')) {
      throw new Error('bKash returned an invalid checkout address.');
    }
    await pool.query(
      `UPDATE vending_orders SET bkash_payment_id = $1, updated_at = now()
       WHERE id = $2 AND payment_status = 'pending'`,
      [result.paymentId, id],
    );
    return sendJson(response, 201, { orderId: publicOrderId, checkoutUrl: checkoutUrl.href });
  } catch (error) {
    await pool.query(
      `UPDATE vending_orders SET payment_status = 'create_failed', order_status = 'payment_failed', updated_at = now()
       WHERE id = $1 AND payment_status = 'pending'`,
      [id],
    );
    throw error;
  }
}

function cryptoRandomUUID() {
  return randomBytes(16).toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-4$3-a$4-$5');
}

function sameAmount(a, b) {
  const left = Number(a);
  const right = Number(b);
  return Number.isFinite(left) && Number.isFinite(right) && Math.round(left * 100) === Math.round(right * 100);
}

async function queryBkashPayment(paymentId) {
  return bkash('/payment/status', { paymentID: paymentId });
}

async function callback(request, response, url) {
  const paymentId = url.searchParams.get('paymentID') || url.searchParams.get('paymentId');
  const callbackStatus = (url.searchParams.get('status') || '').toLowerCase();
  if (!paymentId) return response.writeHead(400).end('Missing payment ID');

  const found = await pool.query('SELECT * FROM vending_orders WHERE bkash_payment_id = $1', [paymentId]);
  if (!found.rowCount) return response.writeHead(404).end('Unknown payment');
  const order = found.rows[0];
  if (order.payment_status === 'paid') return redirectToOrder(response, order.public_order_id);

  let verified = null;
  if (callbackStatus === 'success') {
    try {
      verified = await bkash('/payment/execute', { paymentId });
    } catch {
      // The execute result can time out after bKash has completed the debit.
      verified = await queryBkashPayment(paymentId);
    }
  } else {
    // Never trust the callback status alone; check whether bKash completed it.
    try { verified = await queryBkashPayment(paymentId); } catch { verified = null; }
  }

  if (verified?.transactionStatus === 'Completed') {
    const expectedAmount = Number(order.total_amount);
    const invoice = verified.merchantInvoiceNumber || verified.merchantInvoice;
    if (!sameAmount(verified.amount, expectedAmount)
      || verified.currency !== 'BDT'
      || invoice !== order.merchant_invoice_number
      || verified.paymentId && verified.paymentId !== paymentId) {
      await pool.query(
        `UPDATE vending_orders SET payment_status = 'verification_mismatch', order_status = 'payment_review',
         callback_status = $1, updated_at = now() WHERE id = $2`,
        [callbackStatus, order.id],
      );
      return redirectToOrder(response, order.public_order_id);
    }
    await pool.query(
      `UPDATE vending_orders SET payment_status = 'paid', order_status = 'awaiting_machine',
       bkash_trx_id = $1, callback_status = $2, updated_at = now()
       WHERE id = $3 AND payment_status <> 'paid'`,
      [verified.trxId || verified.trxID || null, callbackStatus, order.id],
    );
  } else if (callbackStatus === 'failure' || callbackStatus === 'cancel') {
    await pool.query(
      `UPDATE vending_orders SET payment_status = $1, order_status = 'payment_failed',
       callback_status = $2, updated_at = now()
       WHERE id = $3 AND payment_status = 'pending'`,
      [callbackStatus === 'cancel' ? 'cancelled' : 'failed', callbackStatus, order.id],
    );
  }
  return redirectToOrder(response, order.public_order_id);
}

async function getOrder(response, publicId) {
  const result = await pool.query(
    `SELECT public_order_id, items, total_amount, currency, payment_status, order_status, created_at
     FROM vending_orders WHERE public_order_id = $1`,
    [publicId],
  );
  if (!result.rowCount) return sendJson(response, 404, { message: 'Order not found.' });
  const order = result.rows[0];
  return sendJson(response, 200, {
    orderId: order.public_order_id,
    items: order.items,
    total: Number(order.total_amount),
    currency: order.currency,
    status: order.payment_status === 'paid' ? order.order_status : order.payment_status,
    paymentStatus: order.payment_status,
    createdAt: order.created_at,
  });
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, PUBLIC_ORIGIN);
  try {
    if (url.pathname === '/healthz' && request.method === 'GET') {
      return sendJson(response, 200, { ok: true, provider: 'bkash', environment: BKASH_ENV });
    }
    if (url.pathname === API_PATH + '/payments/bkash/create' && request.method === 'POST') {
      return await createBkashPayment(request, response);
    }
    if (url.pathname === API_PATH + '/payments/bkash/callback' && request.method === 'GET') {
      return await callback(request, response, url);
    }
    const orderMatch = url.pathname.match(/^\/vending-api\/orders\/(FG-[A-F0-9]{14})$/);
    if (orderMatch && request.method === 'GET') return await getOrder(response, orderMatch[1]);
    return sendJson(response, 404, { message: 'Not found.' });
  } catch (error) {
    console.error('vending-api request failed:', error.message);
    return sendJson(response, 502, {
      message: 'Payment service is temporarily unavailable. No payment has been confirmed.',
    });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`FINGEEN vending payment API listening on http://${HOST}:${PORT} (${BKASH_ENV})`);
});

async function shutdown() {
  server.close();
  await pool.end();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
