import { FieldValue } from "firebase-admin/firestore";
import { onRequest } from "firebase-functions/v2/https";
import Stripe from "stripe";
import {
  type BillingInterval,
  db,
  getTierLimits,
  isAdminUser,
  normalizePricingRegion,
  type PricingRegion,
  REGIONAL_PRICING,
  stripeSecretKey,
  stripeWebhookSecret,
  type SubscriptionTier,
  todayUtcDate,
  verifyOptionalUser,
} from "./shared";

const REGION = "asia-northeast3";

export interface StoredSubscription {
  tier: SubscriptionTier;
  status: "free" | "active" | "trialing" | "past_due" | "canceled";
  pricingRegion: PricingRegion;
  interval: BillingInterval | null;
  currentPeriodEndMs: number | null;
  cancelAtPeriodEnd: boolean;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
}

export interface StoredUsage {
  dailyTurnCount: number;
  dailyTtsChars: number;
  lastResetDate: string;
}

function defaultSubscription(): StoredSubscription {
  return {
    tier: "free",
    status: "free",
    pricingRegion: "tier1_usd",
    interval: null,
    currentPeriodEndMs: null,
    cancelAtPeriodEnd: false,
    stripeCustomerId: null,
    stripeSubscriptionId: null,
  };
}

function getStripeClient(): Stripe {
  const key = stripeSecretKey.value() || process.env.STRIPE_SECRET_KEY || "";
  if (!key) {
    throw new Error("STRIPE_SECRET_KEY is not configured.");
  }
  return new Stripe(key);
}

function getAppBaseUrl(): string {
  return (process.env.APP_BASE_URL ?? "https://todagi.vercel.app").replace(/\/$/, "");
}

const DEFAULT_STRIPE_PRICE_IDS: Record<string, string> = {
  STRIPE_PRICE_TIER1_USD_PRO_MONTH: "price_1UsFM3CcC6zR8DBruDuotTHv",
  STRIPE_PRICE_TIER1_USD_PRO_YEAR: "price_1UsFM7CcC6zR8DBrQnnbM6OD",
  STRIPE_PRICE_TIER2_KRW_PRO_MONTH: "price_1UsFM9CcC6zR8DBrtJFjFUHB",
  STRIPE_PRICE_TIER2_KRW_PRO_YEAR: "price_1UsFMACcC6zR8DBrM4XOaJu5",
  STRIPE_PRICE_TIER2_JPY_PRO_MONTH: "price_1UsFMCCcC6zR8DBrVXCdN8rC",
  STRIPE_PRICE_TIER2_JPY_PRO_YEAR: "price_1UsFMDCcC6zR8DBrndpZVdas",
  STRIPE_PRICE_TIER3_USD_PRO_MONTH: "price_1UsFMECcC6zR8DBr0NaQOTv5",
  STRIPE_PRICE_TIER3_USD_PRO_YEAR: "price_1UsFMFCcC6zR8DBrK6sI3UeV",
  STRIPE_PRICE_TIER1_USD_PLUS_MONTH: "price_1UsFMjCcC6zR8DBr5s3rbNfI",
  STRIPE_PRICE_TIER1_USD_PLUS_YEAR: "price_1UsFMlCcC6zR8DBrJ5yFwX7N",
  STRIPE_PRICE_TIER2_KRW_PLUS_MONTH: "price_1UsFMmCcC6zR8DBrFvfLfTRs",
  STRIPE_PRICE_TIER2_KRW_PLUS_YEAR: "price_1UsFMnCcC6zR8DBrdBBJtooa",
  STRIPE_PRICE_TIER2_JPY_PLUS_MONTH: "price_1UsFMpCcC6zR8DBrc1Gp4aoq",
  STRIPE_PRICE_TIER2_JPY_PLUS_YEAR: "price_1UsFMqCcC6zR8DBrB3aGimR5",
  STRIPE_PRICE_TIER3_USD_PLUS_MONTH: "price_1UsFMrCcC6zR8DBrruYciS7n",
  STRIPE_PRICE_TIER3_USD_PLUS_YEAR: "price_1UsFMtCcC6zR8DBrbBinKj8s",
};

function resolveConfiguredPriceId(
  region: PricingRegion,
  tier: "pro" | "plus",
  interval: BillingInterval,
): string | null {
  const envName = `STRIPE_PRICE_${region.toUpperCase()}_${tier.toUpperCase()}_${interval.toUpperCase()}`;
  const value = process.env[envName]?.trim() || DEFAULT_STRIPE_PRICE_IDS[envName];
  return value ? value : null;
}

function getSubscriptionDocRef(uid: string) {
  return db.collection("users").doc(uid).collection("billing").doc("subscription");
}

function getUsageDocRef(uid: string) {
  return db.collection("users").doc(uid).collection("billing").doc("usage");
}

export async function getUserSubscription(uid: string): Promise<StoredSubscription> {
  const snap = await getSubscriptionDocRef(uid).get();
  if (!snap.exists) return defaultSubscription();
  const d = snap.data() ?? {};
  const rawTier = d.tier === "plus" || d.tier === "pro" ? d.tier : "free";
  const status =
    d.status === "active" ||
    d.status === "trialing" ||
    d.status === "past_due" ||
    d.status === "canceled"
      ? d.status
      : "free";
  const currentPeriodEndMs =
    typeof d.currentPeriodEndMs === "number" ? d.currentPeriodEndMs : null;
  const expired =
    (status === "canceled" || status === "past_due") &&
    currentPeriodEndMs !== null &&
    currentPeriodEndMs < Date.now();
  const effectiveTier: SubscriptionTier =
    expired || status === "free" ? "free" : rawTier;

  return {
    tier: effectiveTier,
    status: expired ? "canceled" : status,
    pricingRegion: normalizePricingRegion(d.pricingRegion),
    interval: d.interval === "month" || d.interval === "year" ? d.interval : null,
    currentPeriodEndMs,
    cancelAtPeriodEnd: d.cancelAtPeriodEnd === true,
    stripeCustomerId: typeof d.stripeCustomerId === "string" ? d.stripeCustomerId : null,
    stripeSubscriptionId:
      typeof d.stripeSubscriptionId === "string" ? d.stripeSubscriptionId : null,
  };
}

export async function getUserUsage(uid: string): Promise<StoredUsage> {
  const today = todayUtcDate();
  const snap = await getUsageDocRef(uid).get();
  if (!snap.exists) {
    return { dailyTurnCount: 0, dailyTtsChars: 0, lastResetDate: today };
  }
  const d = snap.data() ?? {};
  if (d.lastResetDate !== today) {
    return { dailyTurnCount: 0, dailyTtsChars: 0, lastResetDate: today };
  }
  return {
    dailyTurnCount: typeof d.dailyTurnCount === "number" ? Math.max(0, d.dailyTurnCount) : 0,
    dailyTtsChars: typeof d.dailyTtsChars === "number" ? Math.max(0, d.dailyTtsChars) : 0,
    lastResetDate: today,
  };
}

export async function consumeTurnQuota(
  uid: string,
  tier: SubscriptionTier,
  region: PricingRegion,
  isAdmin: boolean,
): Promise<{
  allowed: boolean;
  dailyTurnCount: number;
  dailyTurnLimit: number;
  lastResetDate: string;
}> {
  const limits = getTierLimits(tier, region, isAdmin);
  const today = todayUtcDate();
  const usageRef = getUsageDocRef(uid);

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(usageRef);
    const data = snap.exists ? snap.data() ?? {} : {};
    const sameDay = data.lastResetDate === today;
    const currentTurns = sameDay && typeof data.dailyTurnCount === "number" ? data.dailyTurnCount : 0;
    const currentTts = sameDay && typeof data.dailyTtsChars === "number" ? data.dailyTtsChars : 0;

    if (!isAdmin && currentTurns >= limits.dailyTurnLimit) {
      return {
        allowed: false,
        dailyTurnCount: currentTurns,
        dailyTurnLimit: limits.dailyTurnLimit,
        lastResetDate: today,
      };
    }

    const nextTurns = currentTurns + 1;
    tx.set(
      usageRef,
      {
        dailyTurnCount: nextTurns,
        dailyTtsChars: currentTts,
        lastResetDate: today,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
    return {
      allowed: true,
      dailyTurnCount: nextTurns,
      dailyTurnLimit: limits.dailyTurnLimit,
      lastResetDate: today,
    };
  });
}

export async function consumeTtsQuota(
  uid: string,
  charCount: number,
  tier: SubscriptionTier,
  region: PricingRegion,
  isAdmin: boolean,
): Promise<{
  allowed: boolean;
  reason?: "tts_upgrade_required" | "tts_daily_limit_reached";
  dailyTtsChars: number;
  ttsDailyCharLimit: number;
  lastResetDate: string;
}> {
  const limits = getTierLimits(tier, region, isAdmin);
  const today = todayUtcDate();
  const usageRef = getUsageDocRef(uid);

  if (!isAdmin && limits.ttsDailyCharLimit <= 0) {
    return {
      allowed: false,
      reason: "tts_upgrade_required",
      dailyTtsChars: 0,
      ttsDailyCharLimit: 0,
      lastResetDate: today,
    };
  }

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(usageRef);
    const data = snap.exists ? snap.data() ?? {} : {};
    const sameDay = data.lastResetDate === today;
    const currentTurns = sameDay && typeof data.dailyTurnCount === "number" ? data.dailyTurnCount : 0;
    const currentTts = sameDay && typeof data.dailyTtsChars === "number" ? data.dailyTtsChars : 0;

    if (!isAdmin && currentTts + charCount > limits.ttsDailyCharLimit) {
      return {
        allowed: false,
        reason: "tts_daily_limit_reached",
        dailyTtsChars: currentTts,
        ttsDailyCharLimit: limits.ttsDailyCharLimit,
        lastResetDate: today,
      };
    }

    const nextTts = currentTts + charCount;
    tx.set(
      usageRef,
      {
        dailyTurnCount: currentTurns,
        dailyTtsChars: nextTts,
        lastResetDate: today,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
    return {
      allowed: true,
      dailyTtsChars: nextTts,
      ttsDailyCharLimit: limits.ttsDailyCharLimit,
      lastResetDate: today,
    };
  });
}

async function persistSubscriptionUpdate(
  uid: string,
  payload: {
    tier: SubscriptionTier;
    status: StoredSubscription["status"];
    pricingRegion: PricingRegion;
    interval: BillingInterval | null;
    currentPeriodEndMs: number | null;
    cancelAtPeriodEnd: boolean;
    stripeCustomerId: string | null;
    stripeSubscriptionId: string | null;
  },
): Promise<void> {
  const batch = db.batch();
  batch.set(
    getSubscriptionDocRef(uid),
    {
      ...payload,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
  batch.set(
    db.collection("adminSubscriptions").doc(uid),
    {
      tier: payload.tier,
      status: payload.status,
      pricingRegion: payload.pricingRegion,
      interval: payload.interval,
      currentPeriodEndMs: payload.currentPeriodEndMs,
      cancelAtPeriodEnd: payload.cancelAtPeriodEnd,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
  await batch.commit();
}

function mapStripeStatus(status: string): StoredSubscription["status"] {
  if (status === "active") return "active";
  if (status === "trialing") return "trialing";
  if (status === "past_due" || status === "unpaid") return "past_due";
  if (status === "canceled" || status === "incomplete_expired") return "canceled";
  return "free";
}

function getPeriodEndMs(subscription: Stripe.Subscription): number | null {
  const firstItemEnd = subscription.items?.data?.[0]?.current_period_end;
  const legacyEnd = (subscription as unknown as { current_period_end?: number }).current_period_end;
  const seconds = typeof firstItemEnd === "number" ? firstItemEnd : legacyEnd;
  return typeof seconds === "number" ? seconds * 1000 : null;
}

export const createStripeCheckout = onRequest(
  { region: REGION, cors: true, secrets: [stripeSecretKey], timeoutSeconds: 30 },
  async (req, res) => {
    if (req.method !== "POST") {
      res.status(405).json({ error: "Method not allowed." });
      return;
    }
    const user = await verifyOptionalUser(req);
    if (!user) {
      res.status(401).json({ error: "Authentication is required." });
      return;
    }

    const body = (req.body ?? {}) as {
      tier?: string;
      interval?: string;
      pricingRegion?: string;
    };
    const tier: "pro" | "plus" = body.tier === "plus" ? "plus" : "pro";
    const interval: BillingInterval = body.interval === "year" ? "year" : "month";
    const pricingRegion = normalizePricingRegion(body.pricingRegion);
    const priceSpec = REGIONAL_PRICING[pricingRegion];

    try {
      const stripe = getStripeClient();
      const existingSub = await getUserSubscription(user.uid);
      let customerId = existingSub.stripeCustomerId;
      if (!customerId) {
        const customer = await stripe.customers.create({
          email: user.email || undefined,
          metadata: { firebaseUid: user.uid, app: "todagi" },
        });
        customerId = customer.id;
        await getSubscriptionDocRef(user.uid).set(
          {
            stripeCustomerId: customerId,
            pricingRegion,
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        );
      }

      const configuredPriceId = resolveConfiguredPriceId(pricingRegion, tier, interval);
      const unitAmount =
        tier === "plus"
          ? interval === "year"
            ? priceSpec.plusYearlyAmount
            : priceSpec.plusMonthlyAmount
          : interval === "year"
            ? priceSpec.proYearlyAmount
            : priceSpec.proMonthlyAmount;

      const lineItem: Stripe.Checkout.SessionCreateParams.LineItem = configuredPriceId
        ? { price: configuredPriceId, quantity: 1 }
        : {
            quantity: 1,
            price_data: {
              currency: priceSpec.currency,
              unit_amount: unitAmount,
              recurring: { interval },
              product_data: {
                name: `Todagi ${tier === "plus" ? "Plus" : "Pro"} (${interval === "year" ? "Yearly" : "Monthly"})`,
                description:
                  tier === "plus"
                    ? "Unlimited chat, 5 custom friends, extended memory & on-demand voice"
                    : "Unlimited chat, 2 custom friends, long-term memory",
              },
            },
          };

      const appBaseUrl = getAppBaseUrl();
      const session = await stripe.checkout.sessions.create({
        mode: "subscription",
        customer: customerId,
        line_items: [lineItem],
        success_url: `${appBaseUrl}/?checkout=success`,
        cancel_url: `${appBaseUrl}/?checkout=cancel`,
        allow_promotion_codes: true,
        metadata: {
          firebaseUid: user.uid,
          tier,
          interval,
          pricingRegion,
          app: "todagi",
        },
        subscription_data: {
          metadata: {
            firebaseUid: user.uid,
            tier,
            interval,
            pricingRegion,
            app: "todagi",
          },
        },
      });

      if (!session.url) {
        res.status(502).json({ error: "Stripe did not return a checkout URL." });
        return;
      }
      res.json({ url: session.url });
    } catch (error) {
      console.error("createStripeCheckout failed", error);
      res.status(500).json({ error: "Could not start checkout." });
    }
  },
);

export const createStripePortal = onRequest(
  { region: REGION, cors: true, secrets: [stripeSecretKey], timeoutSeconds: 30 },
  async (req, res) => {
    if (req.method !== "POST") {
      res.status(405).json({ error: "Method not allowed." });
      return;
    }
    const user = await verifyOptionalUser(req);
    if (!user) {
      res.status(401).json({ error: "Authentication is required." });
      return;
    }
    try {
      const sub = await getUserSubscription(user.uid);
      if (!sub.stripeCustomerId) {
        res.status(404).json({ error: "No active Stripe customer found." });
        return;
      }
      const stripe = getStripeClient();
      const portal = await stripe.billingPortal.sessions.create({
        customer: sub.stripeCustomerId,
        return_url: `${getAppBaseUrl()}/`,
      });
      res.json({ url: portal.url });
    } catch (error) {
      console.error("createStripePortal failed", error);
      res.status(500).json({ error: "Could not open billing portal." });
    }
  },
);

export const stripeWebhook = onRequest(
  { region: REGION, secrets: [stripeSecretKey, stripeWebhookSecret], timeoutSeconds: 30 },
  async (req, res) => {
    if (req.method !== "POST") {
      res.status(405).send("Method not allowed.");
      return;
    }
    const signature = req.headers["stripe-signature"];
    if (typeof signature !== "string") {
      res.status(400).send("Missing Stripe signature.");
      return;
    }
    const secret = stripeWebhookSecret.value() || process.env.STRIPE_WEBHOOK_SECRET || "";
    if (!secret) {
      res.status(500).send("Webhook secret is not configured.");
      return;
    }

    let event: Stripe.Event;
    try {
      const stripe = getStripeClient();
      event = stripe.webhooks.constructEvent(req.rawBody, signature, secret);
    } catch (error) {
      console.error("Stripe webhook signature verification failed", error);
      res.status(400).send("Webhook signature verification failed.");
      return;
    }

    try {
      if (event.type === "checkout.session.completed") {
        const session = event.data.object as Stripe.Checkout.Session;
        const uid = session.metadata?.firebaseUid;
        if (uid) {
          const tier: SubscriptionTier =
            session.metadata?.tier === "plus"
              ? "plus"
              : session.metadata?.tier === "pro"
                ? "pro"
                : "free";
          const interval: BillingInterval | null =
            session.metadata?.interval === "year"
              ? "year"
              : session.metadata?.interval === "month"
                ? "month"
                : null;
          const pricingRegion = normalizePricingRegion(session.metadata?.pricingRegion);
          let currentPeriodEndMs: number | null = null;
          let stripeSubscriptionId: string | null =
            typeof session.subscription === "string" ? session.subscription : null;

          if (stripeSubscriptionId) {
            try {
              const stripe = getStripeClient();
              const subObj = await stripe.subscriptions.retrieve(stripeSubscriptionId);
              currentPeriodEndMs = getPeriodEndMs(subObj);
            } catch (err) {
              console.warn("Could not retrieve subscription after checkout:", err);
            }
          }

          await persistSubscriptionUpdate(uid, {
            tier,
            status: "active",
            pricingRegion,
            interval,
            currentPeriodEndMs,
            cancelAtPeriodEnd: false,
            stripeCustomerId: typeof session.customer === "string" ? session.customer : null,
            stripeSubscriptionId,
          });
        }
      } else if (
        event.type === "customer.subscription.updated" ||
        event.type === "customer.subscription.deleted"
      ) {
        const sub = event.data.object as Stripe.Subscription;
        const uid = sub.metadata?.firebaseUid;
        if (uid) {
          const mappedStatus = mapStripeStatus(sub.status);
          const rawTier: SubscriptionTier =
            sub.metadata?.tier === "plus"
              ? "plus"
              : sub.metadata?.tier === "pro"
                ? "pro"
                : "free";
          const interval: BillingInterval | null =
            sub.metadata?.interval === "year"
              ? "year"
              : sub.metadata?.interval === "month"
                ? "month"
                : null;
          const tier: SubscriptionTier =
            event.type === "customer.subscription.deleted" || mappedStatus === "canceled"
              ? "free"
              : rawTier;
          await persistSubscriptionUpdate(uid, {
            tier,
            status: event.type === "customer.subscription.deleted" ? "canceled" : mappedStatus,
            pricingRegion: normalizePricingRegion(sub.metadata?.pricingRegion),
            interval,
            currentPeriodEndMs: getPeriodEndMs(sub),
            cancelAtPeriodEnd: sub.cancel_at_period_end === true,
            stripeCustomerId: typeof sub.customer === "string" ? sub.customer : null,
            stripeSubscriptionId: sub.id,
          });
        }
      } else if (event.type === "invoice.payment_failed") {
        const invoice = event.data.object as Stripe.Invoice;
        const customerId = typeof invoice.customer === "string" ? invoice.customer : null;
        if (customerId) {
          const stripe = getStripeClient();
          const customer = await stripe.customers.retrieve(customerId);
          const uid =
            !customer.deleted && customer.metadata?.firebaseUid
              ? customer.metadata.firebaseUid
              : null;
          if (uid) {
            const existing = await getUserSubscription(uid);
            await persistSubscriptionUpdate(uid, {
              ...existing,
              status: "past_due",
            });
          }
        }
      }

      res.json({ received: true });
    } catch (error) {
      console.error("Stripe webhook handler failed", error);
      res.status(500).send("Webhook handler failed.");
    }
  },
);

export const recordTurnUsage = onRequest(
  { region: REGION, cors: true },
  async (req, res) => {
    if (req.method !== "POST") {
      res.status(405).json({ error: "Method not allowed." });
      return;
    }
    const user = await verifyOptionalUser(req);
    if (!user) {
      res.status(401).json({ error: "Authentication is required." });
      return;
    }
    try {
      const admin = await isAdminUser(user);
      const sub = await getUserSubscription(user.uid);
      const result = await consumeTurnQuota(user.uid, sub.tier, sub.pricingRegion, admin);
      res.status(result.allowed ? 200 : 429).json({
        ...result,
        tier: admin ? "plus" : sub.tier,
      });
    } catch (error) {
      console.error("recordTurnUsage failed", error);
      res.status(500).json({ error: "Could not record turn usage." });
    }
  },
);
