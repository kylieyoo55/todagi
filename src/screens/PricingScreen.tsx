import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { REGIONAL_PRICING } from "../../lib/pricing";
import type { BillingInterval, PricingRegion } from "../../lib/types";
import { ChoicePill } from "../components/ChoicePill";
import { PageHeading } from "../components/PageHeading";
import { Pill } from "../components/Pill";
import { useAppContext } from "../state/AppContext";
import { styles } from "../styles";
import { Footer } from "./Footer";

const REGION_LIST: PricingRegion[] = [
  "tier2_krw",
  "tier1_usd",
  "tier2_jpy",
  "tier3_usd",
];

export function PricingScreen() {
  const {
    wide,
    subscription,
    pricingRegion,
    billingBusy,
    startCheckout,
    openBillingPortal,
    text,
  } = useAppContext();
  const [interval, setInterval] = useState<BillingInterval>("month");
  const [selectedRegion, setSelectedRegion] = useState<PricingRegion>(pricingRegion);

  const spec = REGIONAL_PRICING[selectedRegion];
  const proPrice = interval === "year" ? spec.proYearlyDisplay : spec.proMonthlyDisplay;
  const plusPrice = interval === "year" ? spec.plusYearlyDisplay : spec.plusMonthlyDisplay;
  const perLabel = interval === "year" ? "/ yr" : "/ mo";

  return (
    <ScrollView contentContainerStyle={[styles.page, wide && styles.pageWide]}>
      <PageHeading title={text("pricingTitle")} subtitle={text("pricingSub")} />

      <View style={styles.pricingControls}>
        <View style={styles.filterRowCompact}>
          <ChoicePill
            label={text("monthly")}
            active={interval === "month"}
            onPress={() => setInterval("month")}
          />
          <ChoicePill
            label={`${text("yearly")} · ${text("yearlySaveBadge")}`}
            active={interval === "year"}
            onPress={() => setInterval("year")}
          />
        </View>
        <View style={styles.filterRowCompact}>
          {REGION_LIST.map((regionKey) => (
            <ChoicePill
              key={regionKey}
              label={REGIONAL_PRICING[regionKey].label}
              active={selectedRegion === regionKey}
              onPress={() => setSelectedRegion(regionKey)}
            />
          ))}
        </View>
      </View>

      <View style={[styles.pricingGrid, wide && styles.pricingGridWide]}>
        {/* Free */}
        <View style={styles.pricingCard}>
          <View style={styles.pricingHeaderRow}>
            <Text style={styles.pricingPlanName}>{text("planFree")}</Text>
            {subscription.tier === "free" ? (
              <View style={styles.planBadgeMuted}>
                <Text style={styles.planBadgeMutedText}>{text("currentPlan")}</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.pricingPrice}>
            {`${spec.symbol}0`} <Text style={styles.pricingPer}>{perLabel}</Text>
          </Text>
          <View style={styles.pricingFeatureList}>
            <Text style={styles.pricingFeature}>• {text("featureTurnsFree")}</Text>
            <Text style={styles.pricingFeature}>• {text("featureMemoryBasic")}</Text>
            <Text style={styles.pricingFeature}>• {text("featureCustomFree")}</Text>
            <Text style={styles.pricingFeature}>• {text("featureTtsFree")}</Text>
          </View>
          <View style={styles.pricingCta}>
            <Pill
              label={subscription.tier === "free" ? text("currentPlan") : text("planFree")}
              variant="outline"
              disabled
              onPress={() => undefined}
            />
          </View>
        </View>

        {/* Pro */}
        <View style={[styles.pricingCard, styles.pricingCardFeatured]}>
          <View style={styles.pricingHeaderRow}>
            <Text style={styles.pricingPlanName}>{text("planPro")}</Text>
            <View style={styles.planBadgeFeatured}>
              <Text style={styles.planBadgeFeaturedText}>
                {subscription.tier === "pro" ? text("currentPlan") : text("popularBadge")}
              </Text>
            </View>
          </View>
          <Text style={styles.pricingPrice}>
            {proPrice} <Text style={styles.pricingPer}>{perLabel}</Text>
          </Text>
          <View style={styles.pricingFeatureList}>
            <Text style={styles.pricingFeature}>✓ {text("featureTurnsUnlimited")}</Text>
            <Text style={styles.pricingFeature}>✓ {text("featureAllCharacters")}</Text>
            <Text style={styles.pricingFeature}>✓ {text("featureMemoryLong")}</Text>
            <Text style={styles.pricingFeature}>✓ {text("featureCustomPro")}</Text>
            <Text style={styles.pricingFeature}>
              {spec.proIsTextOnly ? "• " : "✓ "}
              {text(spec.proIsTextOnly ? "featureTtsProTextOnly" : "featureTtsPro")}
            </Text>
          </View>
          <View style={styles.pricingCta}>
            <Pill
              label={subscription.tier === "pro" ? text("currentPlan") : text("upgradeNow")}
              disabled={billingBusy || subscription.tier === "pro"}
              onPress={() => void startCheckout("pro", interval, selectedRegion)}
            />
          </View>
        </View>

        {/* Plus */}
        <View style={styles.pricingCard}>
          <View style={styles.pricingHeaderRow}>
            <Text style={styles.pricingPlanName}>{text("planPlus")}</Text>
            {subscription.tier === "plus" ? (
              <View style={styles.planBadgeFeatured}>
                <Text style={styles.planBadgeFeaturedText}>{text("currentPlan")}</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.pricingPrice}>
            {plusPrice} <Text style={styles.pricingPer}>{perLabel}</Text>
          </Text>
          <View style={styles.pricingFeatureList}>
            <Text style={styles.pricingFeature}>✓ {text("featureTurnsUnlimited")}</Text>
            <Text style={styles.pricingFeature}>✓ {text("featureAllCharacters")}</Text>
            <Text style={styles.pricingFeature}>✓ {text("featureMemoryPlus")}</Text>
            <Text style={styles.pricingFeature}>✓ {text("featureCustomPlus")}</Text>
            <Text style={styles.pricingFeature}>
              ✓ {text(selectedRegion === "tier3_usd" ? "featureTtsPlusTier3" : "featureTtsPlus")}
            </Text>
          </View>
          <View style={styles.pricingCta}>
            <Pill
              label={subscription.tier === "plus" ? text("currentPlan") : text("upgradeNow")}
              variant="continuing"
              disabled={billingBusy || subscription.tier === "plus"}
              onPress={() => void startCheckout("plus", interval, selectedRegion)}
            />
          </View>
        </View>
      </View>

      {selectedRegion === "tier3_usd" ? (
        <Text style={styles.adminNotice}>{text("tier3ProTextOnlyNote")}</Text>
      ) : null}

      {subscription.hasStripeCustomer ? (
        <View style={styles.portalActionWrap}>
          <Pill
            label={text("manageSubscription")}
            variant="outline"
            disabled={billingBusy}
            onPress={() => void openBillingPortal()}
          />
        </View>
      ) : null}

      <Footer />
    </ScrollView>
  );
}
