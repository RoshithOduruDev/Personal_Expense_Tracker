const CURRENCY_CONFIG = {
  INR: { symbol: "₹", locale: "en-IN", rate: 1 },
  USD: { symbol: "$", locale: "en-US", rate: 0.012 },
  EUR: { symbol: "€", locale: "de-DE", rate: 0.011 },
  GBP: { symbol: "£", locale: "en-GB", rate: 0.0094 },
  AED: { symbol: "د.إ ", locale: "en-AE", rate: 0.044 },
  JPY: { symbol: "¥", locale: "ja-JP", rate: 1.85 }
};

let currentCurrency = localStorage.getItem("expense_currency") || "INR";

function formatMoney(amountInINR) {
  const cfg = CURRENCY_CONFIG[currentCurrency] || CURRENCY_CONFIG.INR;
  const converted = Number(amountInINR || 0) * cfg.rate;
  const decimals = currentCurrency === "JPY" ? 0 : 2;
  return `${cfg.symbol}${converted.toLocaleString(cfg.locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  })}`;
}

document.addEventListener("DOMContentLoaded", () => {
  const select = document.getElementById("currencySelect");
  if (select) {
    select.value = currentCurrency;
    select.addEventListener("change", (e) => {
      currentCurrency = e.target.value;
      localStorage.setItem("expense_currency", currentCurrency);
      // Re-render dashboard with the selected currency
      if (typeof loadExpenses === "function") loadExpenses();
      else location.reload();
    });
  }
});
