import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import i18n from "../i18n";
import HospitalPricingPage from "./HospitalPricingPage";

beforeEach(async () => i18n.changeLanguage("en"));

test("calculates an estimate and uses edited policy settings for quick and batch pricing", () => {
  render(<HospitalPricingPage />);
  fireEvent.change(screen.getByLabelText("Landed cost"), { target: { value: "4000000" } });
  expect(screen.getByText(/4,781,000 IQD/)).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Pricing policies and settings" }));
  fireEvent.change(screen.getByLabelText("IQD rounding increment"), { target: { value: "10000" } });
  fireEvent.click(screen.getByRole("button", { name: "Quick calculator" }));
  expect(screen.getByText(/4,790,000 IQD/)).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Item register" }));
  fireEvent.click(screen.getByRole("button", { name: "Add item" }));
  fireEvent.change(screen.getByLabelText("Landed cost for item 1"), { target: { value: "4000000" } });
  expect(screen.getByText("4,790,000")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Remove for item 1" }));
  expect(screen.queryByText("4,790,000")).not.toBeInTheDocument();
});
