import React, { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import useUiTranslation from "../utils/useUiTranslation";
import {
  calculateHospitalPrice, pricingCategories, tierBounds, workbookSettings,
} from "../utils/hospitalPricing";

const control = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900";
const panel = "rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900";
const estimate = { category: "Medications", currency: "IQD", cost: "" };
const maxItems = 200;
const money = new Intl.NumberFormat(undefined, { maximumFractionDigits: 4 });
const dollars = new Intl.NumberFormat(undefined, { style: "currency", currency: "USD" });
const percent = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const statusMessages = {
  empty: "Enter landed cost to calculate a price.",
  invalid_cost: "Enter a nonnegative landed cost with up to four decimal places.",
  invalid_settings: "Set positive exchange and rounding values and valid markup rates.",
  out_of_range: "The IQD-equivalent cost exceeds the workbook’s highest tier.",
};

function CategoryOptions({ text }) {
  return pricingCategories.map(category => <option key={category} value={category}>{text(category)}</option>);
}

function CurrencyOptions() {
  return <><option value="IQD">IQD</option><option value="USD">USD</option></>;
}

export default function HospitalPricingPage() {
  const text = useUiTranslation();
  const [view, setView] = useState("Quick calculator");
  const [input, setInput] = useState(estimate);
  const [settings, setSettings] = useState(workbookSettings);
  const [policy, setPolicy] = useState("Medications");
  const [rows, setRows] = useState([]);
  const [nextId, setNextId] = useState(1);
  const result = calculateHospitalPrice(input, settings);
  const setField = (field, value) => setInput(previous => ({ ...previous, [field]: value }));
  const updateRow = (id, field, value) =>
    setRows(previous => previous.map(row => row.id === id ? { ...row, [field]: value } : row));
  const addRow = () => {
    if (rows.length >= maxItems) return;
    setRows(previous => [...previous, { ...estimate, id: nextId, code: "", description: "" }]);
    setNextId(previous => previous + 1);
  };

  return (
    <main className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-bold">{text("Hospital pricing calculator")}</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          {text("Estimates use the workbook’s example rates. Enter your approved rates and exchange rate before relying on an estimate. Changes last until you leave this page.")}
        </p>
      </header>
      <nav aria-label={text("Pricing views")} className="flex flex-wrap gap-2">
        {["Quick calculator", "Item register", "Pricing policies and settings"].map(tab => (
          <button key={tab} type="button" aria-pressed={view === tab} onClick={() => setView(tab)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold ${view === tab ? "bg-indigo-700 text-white" : "border border-slate-300"}`}>
            {text(tab)}
          </button>
        ))}
      </nav>
      {view === "Quick calculator" && (
        <div className="grid gap-4 lg:grid-cols-[minmax(16rem,1fr)_2fr]">
          <section className={`${panel} space-y-3`}>
            <label className="block text-sm font-medium">{text("Category")}
              <select className={control} value={input.category} onChange={event => setField("category", event.target.value)}><CategoryOptions text={text} /></select>
            </label>
            <div className="grid grid-cols-[1fr_2fr] gap-3">
              <label className="block text-sm font-medium">{text("Cost currency")}
                <select className={control} value={input.currency} onChange={event => setField("currency", event.target.value)}><CurrencyOptions /></select>
              </label>
              <label className="block text-sm font-medium">{text("Landed cost")}
                <input className={control} inputMode="decimal" value={input.cost} onChange={event => setField("cost", event.target.value)} />
              </label>
            </div>
            <p className="text-sm">{text("Exchange rate (IQD per USD)")} <b dir="ltr">{settings.exchangeRate || "—"}</b></p>
          </section>
          <section className={panel} aria-live="polite">
            {result.status === "calculated" ? <>
              <p className="text-sm">{text("Final selling price")}</p>
              <p className="mb-4 text-2xl font-bold text-indigo-700 dark:text-indigo-300" dir="ltr">
                {money.format(result.sellingIQD)} IQD <span className="text-base font-medium">/ {dollars.format(result.sellingUSD)}</span>
              </p>
              <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  ["Cost in IQD", money.format(result.costIQD)],
                  ["Progressive markup (IQD)", money.format(result.markupIQD)],
                  ["Unrounded selling price (IQD)", money.format(result.unroundedIQD)],
                  ["Effective markup", percent.format(result.markupPercent) + "%"],
                  ["Gross margin", percent.format(result.marginPercent) + "%"],
                  ["Cost and markup in USD", `${dollars.format(result.costUSD)} / ${dollars.format(result.markupUSD)}`],
                ].map(([label, value]) => <div key={label}><dt className="text-sm">{text(label)}</dt><dd className="font-semibold" dir="ltr">{value}</dd></div>)}
              </dl>
            </> : <p role="status">{text(statusMessages[result.status])}</p>}
          </section>
        </div>
      )}
      {view === "Item register" && (
        <section className={panel}>
          <div className="mb-3 flex justify-between">
            <p>{text("Items")} <span dir="ltr">{rows.length} / {maxItems}</span></p>
            <button type="button" onClick={addRow} disabled={rows.length >= maxItems}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-3 py-2 text-white disabled:opacity-50">
              <Plus aria-hidden="true" size={16} />{text("Add item")}
            </button>
          </div>
          <div className="overflow-auto">
            <table className="w-full text-start text-sm">
              <thead><tr>{["Item code", "Description", "Category", "Cost currency", "Landed cost", "Cost in IQD", "Progressive markup (IQD)", "Selling IQD", "Effective markup", "Selling USD", "Actions"].map(label => (
                <th scope="col" className="px-2 py-2 text-start" key={label}>{text(label)}</th>
              ))}</tr></thead>
              <tbody>
                {rows.map((row, index) => {
                  const price = calculateHospitalPrice(row, settings);
                  const label = field => text("{{field}} for item {{number}}", { field: text(field), number: index + 1 });
                  return <tr key={row.id} className="border-t">
                    {[["code", "Item code"], ["description", "Description"]].map(([field, title]) => (
                      <td className="min-w-24 p-1" key={field}><input className={control} aria-label={label(title)} value={row[field]} onChange={e => updateRow(row.id, field, e.target.value)} /></td>
                    ))}
                    <td className="min-w-36 p-1"><select className={control} aria-label={label("Category")} value={row.category} onChange={e => updateRow(row.id, "category", e.target.value)}><CategoryOptions text={text} /></select></td>
                    <td className="min-w-24 p-1"><select className={control} aria-label={label("Cost currency")} value={row.currency} onChange={e => updateRow(row.id, "currency", e.target.value)}><CurrencyOptions /></select></td>
                    <td className="min-w-28 p-1"><input className={control} aria-label={label("Landed cost")} inputMode="decimal" value={row.cost} onChange={e => updateRow(row.id, "cost", e.target.value)} /></td>
                    {price.status === "calculated" ? [
                      money.format(price.costIQD), money.format(price.markupIQD), money.format(price.sellingIQD),
                      percent.format(price.markupPercent) + "%", dollars.format(price.sellingUSD),
                    ].map((value, cell) => <td key={cell} className="whitespace-nowrap p-2" dir="ltr">{value}</td>)
                      : <td colSpan={5} className="p-2">{price.status === "empty" ? "—" : text(statusMessages[price.status])}</td>}
                    <td className="p-2"><button type="button" aria-label={label("Remove")} className="rounded p-2 text-rose-700"
                      onClick={() => setRows(previous => previous.filter(item => item.id !== row.id))}><Trash2 aria-hidden="true" size={16} /></button></td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div>
          {!rows.length && <p className="px-2 py-4 text-sm text-slate-500">{text("Add items to calculate prices in a batch.")}</p>}
        </section>
      )}
      {view === "Pricing policies and settings" && (
        <section className={panel}>
          <div className="mb-4 flex flex-wrap items-end gap-3">
            {[["exchangeRate", "Exchange rate (IQD per USD)"], ["rounding", "IQD rounding increment"]].map(([field, label]) => (
              <label key={field} className="block text-sm font-medium">{text(label)}
                <input className={control} inputMode="decimal" value={settings[field]} onChange={event => setSettings({ ...settings, [field]: event.target.value })} />
              </label>
            ))}
            <button type="button" className="rounded-lg border px-3 py-2" onClick={() => setSettings(workbookSettings)}>{text("Reset workbook defaults")}</button>
          </div>
          <label className="mb-3 block max-w-xs text-sm font-medium">{text("Category")}
            <select className={control} value={policy} onChange={event => setPolicy(event.target.value)}><CategoryOptions text={text} /></select>
          </label>
          <div className="overflow-auto">
            <table className="w-full text-sm">
              <thead><tr>{["Lower IQD", "Upper IQD", "Markup rate (%)"].map(label => <th scope="col" className="px-2 py-2 text-start" key={label}>{text(label)}</th>)}</tr></thead>
              <tbody>
                {settings.rates[policy].map((rate, index) => (
                  <tr className="border-t" key={tierBounds[index]}>
                    <td className="p-2" dir="ltr">{money.format(tierBounds[index])}</td>
                    <td className="p-2" dir="ltr">{money.format(tierBounds[index + 1])}</td>
                    <td className="p-1"><input className={`${control} max-w-32`} inputMode="decimal" value={rate}
                      aria-label={text("Markup rate for tier {{number}}", { number: index + 1 })}
                      onChange={event => {
                        const rates = settings.rates[policy].map((previous, tier) => tier === index ? event.target.value : previous);
                        setSettings({ ...settings, rates: { ...settings.rates, [policy]: rates } });
                      }} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  );
}
