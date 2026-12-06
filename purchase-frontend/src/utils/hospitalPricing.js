/* global BigInt: readonly */
// Pricing Interface.xlsx: each rate applies only to its IQD cost slice.
export const tierBounds = [
  0, 150000, 450000, 750000, 1000000, 1500000, 2000000,
  2500000, 3000000, 6000000, 10000000, 20000000, 999999999999,
];
export const workbookRates = {
  Chemotherapy: [30, 27, 25, 15, 10, 9, 8, 7, 6, 5, 4, 3],
  Medications: [35, 32, 29, 26, 23, 20, 17, 14, 11, 9, 7, 5],
  Implants: [30, 27, 24, 21, 18, 15, 12, 10, 8, 6, 4.5, 3],
  Consumables: [45, 40, 35, 30, 26, 22, 18, 15, 12, 10, 8, 6],
};
export const hospitalPricingPermissions = ["finance.verify", "procurement.update-cost"];
export const pricingCategories = Object.keys(workbookRates);
export const workbookSettings = { exchangeRate: "1670", rounding: "1000", rates: workbookRates };

const scale = 10000n;
const rateScale = 100n * scale;
const iqdScale = scale * scale;
const totalScale = iqdScale * rateScale;

function decimal(value) {
  const input = String(value ?? "").trim();
  if (!/^\d{1,12}(?:\.\d{1,4})?$/.test(input)) return null;
  const [whole, fraction = ""] = input.split(".");
  return BigInt(whole) * scale + BigInt(fraction.padEnd(4, "0"));
}

export function calculateHospitalPrice({ cost, currency, category }, settings) {
  if (!String(cost).trim()) return { status: "empty" };
  const input = decimal(cost);
  const exchange = decimal(settings.exchangeRate);
  const rounding = decimal(settings.rounding);
  const rates = pricingCategories.includes(category) ? settings.rates[category].map(decimal) : null;
  if (input === null || !["IQD", "USD"].includes(currency)) return { status: "invalid_cost" };
  if (!exchange || !rounding || !rates || rates.some(rate => rate === null)) return { status: "invalid_settings" };

  const costIQD = input * (currency === "USD" ? exchange : scale);
  if (costIQD > BigInt(tierBounds[tierBounds.length - 1]) * iqdScale) return { status: "out_of_range" };
  const markup = rates.reduce((sum, rate, index) => {
    const lower = BigInt(tierBounds[index]) * iqdScale;
    const upper = BigInt(tierBounds[index + 1]) * iqdScale;
    const capped = costIQD < upper ? costIQD : upper;
    return sum + (capped > lower ? capped - lower : 0n) * rate;
  }, 0n);
  const total = costIQD * rateScale + markup;
  const increment = rounding * scale * rateScale;
  const final = ((total + increment - 1n) / increment) * increment;
  const costValue = Number(costIQD) / Number(iqdScale);
  const markupValue = Number(markup) / Number(totalScale);
  const priceValue = Number(final) / Number(totalScale);
  const exchangeValue = Number(exchange) / Number(scale);
  return {
    status: "calculated",
    costIQD: costValue,
    markupIQD: markupValue,
    unroundedIQD: Number(total) / Number(totalScale),
    sellingIQD: priceValue,
    markupPercent: costValue ? 100 * markupValue / costValue : 0,
    marginPercent: priceValue ? 100 * (priceValue - costValue) / priceValue : 0,
    costUSD: costValue / exchangeValue,
    markupUSD: markupValue / exchangeValue,
    sellingUSD: priceValue / exchangeValue,
  };
}
