import { calculateHospitalPrice, workbookSettings } from "./hospitalPricing";

test("matches the workbook's medication example and gross margin", () => {
  const price = calculateHospitalPrice({ category: "Medications", currency: "IQD", cost: "4000000" }, workbookSettings);
  expect(price).toMatchObject({
    status: "calculated", costIQD: 4000000, markupIQD: 780500,
    unroundedIQD: 4780500, sellingIQD: 4781000, markupPercent: 19.5125,
  });
  expect(price.sellingUSD).toBeCloseTo(2862.874251497006);
  expect(price.marginPercent).toBeCloseTo(16.335494666387784);
});

test("converts USD before applying tier slices and rounds an exact multiple only once", () => {
  const price = calculateHospitalPrice({ category: "Medications", currency: "USD", cost: "100" },
    { ...workbookSettings, exchangeRate: "1500", rounding: "500" });
  expect(price).toMatchObject({ costIQD: 150000, markupIQD: 52500, sellingIQD: 202500 });
});

test("supports decimal rate and cost inputs, rejects missing settings, and handles zero cost", () => {
  const input = { category: "Implants", currency: "IQD", cost: "0" };
  expect(calculateHospitalPrice(input, workbookSettings)).toMatchObject({ sellingIQD: 0, markupPercent: 0, marginPercent: 0 });
  expect(calculateHospitalPrice({ ...input, cost: "  " }, workbookSettings)).toEqual({ status: "empty" });
  expect(calculateHospitalPrice({ ...input, cost: "-1" }, workbookSettings)).toEqual({ status: "invalid_cost" });
  expect(calculateHospitalPrice({ ...input, currency: "USD", cost: "999999999999" }, workbookSettings)).toEqual({ status: "out_of_range" });
  expect(calculateHospitalPrice(input, { ...workbookSettings, exchangeRate: "0" })).toEqual({ status: "invalid_settings" });
  expect(calculateHospitalPrice({ ...input, cost: "1.2345" }, {
    ...workbookSettings,
    rates: { ...workbookSettings.rates, Implants: [4.5, ...workbookSettings.rates.Implants.slice(1)] },
  }).markupIQD).toBeCloseTo(0.0555525);
});
