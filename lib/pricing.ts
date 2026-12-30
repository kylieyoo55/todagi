import type { Language } from "./types";

export type SubscriptionTier = "free" | "pro" | "plus";
export type BillingInterval = "month" | "year";
export type PricingRegion = "tier1_usd" | "tier2_krw" | "tier2_jpy" | "tier3_usd";

export interface RegionalPriceSpec {
  region: PricingRegion;
  label: string;
  currency: "usd" | "krw" | "jpy";
  symbol: string;
  proMonthlyAmount: number;
  proYearlyAmount: number;
  proMonthlyDisplay: string;
  proYearlyDisplay: string;
  plusMonthlyAmount: number;
  plusYearlyAmount: number;
  plusMonthlyDisplay: string;
  plusYearlyDisplay: string;
  proTtsChars: number;
  plusTtsChars: number;
  proIsTextOnly: boolean;
}

export const REGIONAL_PRICING: Record<PricingRegion, RegionalPriceSpec> = {
  tier1_usd: {
    region: "tier1_usd",
    label: "🇺🇸 Global / USD",
    currency: "usd",
    symbol: "$",
    proMonthlyAmount: 899,
    proYearlyAmount: 8999,
    proMonthlyDisplay: "$8.99",
    proYearlyDisplay: "$89.99",
    plusMonthlyAmount: 1499,
    plusYearlyAmount: 14999,
    plusMonthlyDisplay: "$14.99",
    plusYearlyDisplay: "$149.99",
    proTtsChars: 1500,
    plusTtsChars: 5000,
    proIsTextOnly: false,
  },
  tier2_krw: {
    region: "tier2_krw",
    label: "🇰🇷 대한민국 / KRW",
    currency: "krw",
    symbol: "₩",
    proMonthlyAmount: 7900,
    proYearlyAmount: 79000,
    proMonthlyDisplay: "₩7,900",
    proYearlyDisplay: "₩79,000",
    plusMonthlyAmount: 13900,
    plusYearlyAmount: 139000,
    plusMonthlyDisplay: "₩13,900",
    plusYearlyDisplay: "₩139,000",
    proTtsChars: 1500,
    plusTtsChars: 5000,
    proIsTextOnly: false,
  },
  tier2_jpy: {
    region: "tier2_jpy",
    label: "🇯🇵 日本 / JPY",
    currency: "jpy",
    symbol: "¥",
    proMonthlyAmount: 1100,
    proYearlyAmount: 11000,
    proMonthlyDisplay: "¥1,100",
    proYearlyDisplay: "¥11,000",
    plusMonthlyAmount: 1980,
    plusYearlyAmount: 19800,
    plusMonthlyDisplay: "¥1,980",
    plusYearlyDisplay: "¥19,800",
    proTtsChars: 1500,
    plusTtsChars: 5000,
    proIsTextOnly: false,
  },
  tier3_usd: {
    region: "tier3_usd",
    label: "🌏 SEA & LatAm / USD",
    currency: "usd",
    symbol: "$",
    proMonthlyAmount: 399,
    proYearlyAmount: 3999,
    proMonthlyDisplay: "$3.99",
    proYearlyDisplay: "$39.99",
    plusMonthlyAmount: 699,
    plusYearlyAmount: 6999,
    plusMonthlyDisplay: "$6.99",
    plusYearlyDisplay: "$69.99",
    proTtsChars: 0,
    plusTtsChars: 3000,
    proIsTextOnly: true,
  },
};

export function getPricingRegionForLanguage(lang: Language): PricingRegion {
  switch (lang) {
    case "ko":
      return "tier2_krw";
    case "ja":
      return "tier2_jpy";
    case "id":
    case "es":
      return "tier3_usd";
    case "en":
    case "zh-CN":
    default:
      return "tier1_usd";
  }
}

export interface TierLimits {
  dailyTurnLimit: number;
  ttsDailyCharLimit: number;
  customCharacterLimit: number;
  customEditsPerMonth: number;
  maxActiveFriends: number;
  longTermMemory: boolean;
  maxHistoryTurns: number;
}

export function getTierLimits(
  tier: SubscriptionTier,
  region: PricingRegion,
  isAdmin = false,
): TierLimits {
  if (isAdmin) {
    return {
      dailyTurnLimit: 999999,
      ttsDailyCharLimit: 999999,
      customCharacterLimit: 50,
      customEditsPerMonth: 999,
      maxActiveFriends: 999,
      longTermMemory: true,
      maxHistoryTurns: 30,
    };
  }
  if (tier === "plus") {
    return {
      dailyTurnLimit: 300,
      ttsDailyCharLimit: region === "tier3_usd" ? 3000 : 5000,
      customCharacterLimit: 5,
      customEditsPerMonth: 999,
      maxActiveFriends: 100,
      longTermMemory: true,
      maxHistoryTurns: 30,
    };
  }
  if (tier === "pro") {
    return {
      dailyTurnLimit: 250,
      ttsDailyCharLimit: region === "tier3_usd" ? 0 : 1500,
      customCharacterLimit: 2,
      customEditsPerMonth: 1,
      maxActiveFriends: 100,
      longTermMemory: true,
      maxHistoryTurns: 20,
    };
  }
  return {
    dailyTurnLimit: 15,
    ttsDailyCharLimit: 0,
    customCharacterLimit: 0,
    customEditsPerMonth: 0,
    maxActiveFriends: 2,
    longTermMemory: false,
    maxHistoryTurns: 10,
  };
}

export function todayUtcDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function currentMonthKey(): string {
  return new Date().toISOString().slice(0, 7);
}
