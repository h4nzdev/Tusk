import crypto from 'node:crypto';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Purchase } from '../models/Purchase.js';
import { User } from '../models/User.js';

const XENDIT_API = 'https://api.xendit.co';

function getSecretKey() {
  const key = process.env.XENDIT_SECRET_KEY;
  if (!key) {
    throw new AppError('Xendit is not configured yet. Add XENDIT_SECRET_KEY to backend/.env.', 503);
  }
  return key;
}

function getClientOrigin() {
  return (process.env.CLIENT_ORIGIN || 'http://localhost:5173').replace(/\/+$/, '');
}

function getPlanPricePhp() {
  const value = Number(process.env.PLAN_PRICE_PHP || 99);
  return Number.isFinite(value) && value >= 1 ? value : 99;
}

async function xenditFetch(path, { method = 'GET', body } = {}) {
  const auth = Buffer.from(`${getSecretKey()}:`).toString('base64');
  const res = await fetch(`${XENDIT_API}${path}`, {
    method,
    headers: {
      Authorization: `Basic ${auth}`,
      Accept: 'application/json',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const detail = data?.message || data?.error_code || `Xendit API error (${res.status}).`;
    throw new AppError(detail, 502);
  }
  return data;
}

export function verifyXenditToken(received, expected) {
  if (!received || !expected) return false;
  const a = Buffer.from(String(received), 'utf8');
  const b = Buffer.from(String(expected), 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function markPurchasePaid(purchase, method = 'Xendit') {
  purchase.status = 'paid';
  if (method) purchase.method = method;
  await purchase.save();
  if (purchase.user) {
    await User.findByIdAndUpdate(purchase.user, { plan: 'paid' });
  } else if (purchase.email) {
    await User.findOneAndUpdate({ email: purchase.email.toLowerCase() }, { plan: 'paid' });
  }
  return purchase;
}

export const createCheckout = asyncHandler(async (req, res) => {
  if (req.user.plan === 'paid') {
    throw new AppError('You already own Tusk Complete.', 409);
  }

  getSecretKey();
  const amountPhp = getPlanPricePhp();
  const origin = getClientOrigin();

  const purchase = await Purchase.create({
    user: req.user._id,
    email: req.user.email,
    name: req.user.name || req.user.email,
    plan: 'Tusk Complete',
    amount: amountPhp,
    currency: 'PHP',
    method: 'Xendit',
    status: 'pending',
  });

  try {
    const invoice = await xenditFetch('/v2/invoices', {
      method: 'POST',
      body: {
        external_id: purchase._id.toString(),
        amount: amountPhp,
        currency: 'PHP',
        payer_email: req.user.email,
        description: 'Tusk Complete — One-time full workspace access',
        customer: {
          given_names: req.user.name || req.user.email,
          email: req.user.email,
        },
        items: [
          {
            name: 'Tusk Complete',
            quantity: 1,
            price: amountPhp,
            category: 'Software',
          },
        ],
        success_redirect_url: `${origin}/overview?payment=success&purchase=${purchase._id.toString()}`,
        failure_redirect_url: `${origin}/upgrade?payment=cancelled`,
      },
    });

    const invoiceId = invoice?.id || '';
    const checkoutUrl = invoice?.invoice_url || '';
    if (!invoiceId || !checkoutUrl) {
      throw new AppError('Xendit did not return an invoice URL.', 502);
    }

    purchase.reference = invoiceId;
    await purchase.save();

    res.status(201).json({ checkoutUrl, purchaseId: purchase._id.toString(), invoiceId });
  } catch (err) {
    await purchase.deleteOne().catch(() => {});
    throw err;
  }
});

export const verifyPurchase = asyncHandler(async (req, res) => {
  const purchase = await Purchase.findOne({ _id: req.params.purchaseId, user: req.user._id });
  if (!purchase) throw new AppError('Purchase not found.', 404);

  if (purchase.status === 'paid') {
    await User.findByIdAndUpdate(req.user._id, { plan: 'paid' });
    return res.json({ paid: true, purchase });
  }

  if (!purchase.reference) {
    return res.json({ paid: false, purchase });
  }

  const invoice = await xenditFetch(`/v2/invoices/${encodeURIComponent(purchase.reference)}`);
  const status = String(invoice?.status || '').toUpperCase();
  const isPaid = status === 'PAID' || status === 'SETTLED';

  if (!isPaid) {
    return res.json({ paid: false, purchase });
  }

  const channel = invoice?.payment_channel || invoice?.payment_method || 'Xendit';
  await markPurchasePaid(purchase, `Xendit (${channel})`);
  res.json({ paid: true, purchase });
});

export const webhook = asyncHandler(async (req, res) => {
  const expected = process.env.XENDIT_WEBHOOK_TOKEN;
  if (expected) {
    const received = req.headers['x-callback-token'];
    if (!verifyXenditToken(received, expected)) {
      throw new AppError('Invalid Xendit webhook token.', 401);
    }
  }

  const status = String(req.body?.status || '').toUpperCase();
  if (status === 'PAID' || status === 'SETTLED') {
    const externalId = req.body?.external_id || '';
    const invoiceId = req.body?.id || '';
    const purchase = externalId
      ? await Purchase.findById(externalId)
      : invoiceId
        ? await Purchase.findOne({ reference: invoiceId })
        : null;
    if (purchase && purchase.status !== 'paid') {
      const channel = req.body?.payment_channel || req.body?.payment_method || 'Xendit';
      await markPurchasePaid(purchase, `Xendit (${channel})`);
    }
  }

  res.json({ received: true });
});

export const listMyPurchases = asyncHandler(async (req, res) => {
  const purchases = await Purchase.find({ user: req.user._id }).sort({ createdAt: -1 });
  res.json({ purchases });
});
