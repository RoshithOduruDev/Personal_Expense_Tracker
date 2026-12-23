const CURRENCY_CONFIG = {
  INR: { symbol: "₹", locale: "en-IN", rate: 1 },
  USD: { symbol: "$", locale: "en-US", rate: 0.012 },
  EUR: { symbol: "€", locale: "de-DE", rate: 0.011 },
  GBP: { symbol: "£", locale: "en-GB", rate: 0.0094 },
  AED: { symbol: "د.إ ", locale: "en-AE", rate: 0.044 },
  JPY: { symbol: "¥", locale: "ja-JP", rate: 1.85 }
};

let currentCurrency = localStorage.getItem("expense_currency") || "INR";
let categoryChartInstance = null;

function formatMoney(amountInINR) {
  const cfg = CURRENCY_CONFIG[currentCurrency] || CURRENCY_CONFIG.INR;
  const converted = Number(amountInINR || 0) * cfg.rate;
  const decimals = currentCurrency === "JPY" ? 0 : 2;
  return `${cfg.symbol}${converted.toLocaleString(cfg.locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  })}`;
}

function renderCategoryChart(categoryTotals) {
  const canvas = document.getElementById("categoryChart");
  const wrapper = document.getElementById("chartWrapper");
  if (!canvas || typeof Chart === "undefined") return;

  const entries = Object.entries(categoryTotals || {}).filter(([, val]) => Number(val) > 0);
  const labels = entries.map(([k]) => k);
  const data = entries.map(([, v]) => Number(v));

  if (categoryChartInstance) categoryChartInstance.destroy();
  if (entries.length === 0) {
    if (wrapper) wrapper.style.display = "none";
    return;
  }
  if (wrapper) wrapper.style.display = "block";

  categoryChartInstance = new Chart(canvas, {
    type: "doughnut",
    data: {
      labels,
      datasets: [{
        data,
        backgroundColor: ["#4f46e5", "#ec4899", "#f59e0b", "#8b5cf6", "#06b6d4", "#10b981"],
        borderWidth: 2,
        borderColor: "#ffffff"
      }]
    },
    options: {
      responsive: true,
      plugins: { legend: { position: "bottom" } }
    }
  });
}

function updateSummaryUI(summary) {
  if (!summary) return;
  const totalSpent = Number(summary.total_spent ?? (summary.total_spent_paise || 0) / 100);
  const budget = Number(summary.monthly_budget ?? (summary.monthly_budget_paise || 0) / 100);
  const remaining = Number(summary.remaining_budget ?? (budget - totalSpent));

  document.getElementById("totalSpent").textContent = formatMoney(totalSpent);
  document.getElementById("remainingBudget").textContent = formatMoney(remaining);
  document.getElementById("totalCount").textContent = summary.total_count ?? summary.count ?? 0;

  const budgetInput = document.getElementById("budgetInput");
  if (budgetInput && budget > 0) budgetInput.value = budget.toFixed(2);

  const byCat = summary.by_category || summary.category_totals || {};
  const breakdown = document.getElementById("categoryBreakdown");
  if (breakdown) {
    const entries = Object.entries(byCat);
    if (entries.length === 0) {
      breakdown.innerHTML = "<p style='color:#64748b;font-size:0.9rem;'>Add an expense to see category totals.</p>";
    } else {
      breakdown.innerHTML = entries.map(([cat, amt]) => {
        return `<div class="category-row"><span>${cat}</span><span>${formatMoney(Number(amt))}</span></div>`;
      }).join("");
    }
  }

  let topCat = "—";
  let topVal = 0;
  for (const [cat, amt] of Object.entries(byCat)) {
    const val = Number(amt);
    if (val > topVal) { topVal = val; topCat = `${cat} (${formatMoney(val)})`; }
  }
  document.getElementById("highestCategory").textContent = topCat;

  renderCategoryChart(byCat);
}

async function loadExpenses() {
  const search = document.getElementById("searchInput")?.value || "";
  const category = document.getElementById("filterCategory")?.value || "All";
  const startDate = document.getElementById("startDate")?.value || "";
  const endDate = document.getElementById("endDate")?.value || "";

  const params = new URLSearchParams({ search, category, start_date: startDate, end_date: endDate });
  const res = await fetch(`/api/expenses?${params.toString()}`);
  if (!res.ok) return;
  const data = await res.json();

  if (data.summary) updateSummaryUI(data.summary);

  const list = document.getElementById("expenseList");
  const expenses = data.expenses || [];
  if (!expenses.length) {
    list.innerHTML = "<p style='color:#64748b;padding:12px 0;'>No expenses recorded yet.</p>";
    return;
  }

  list.innerHTML = `
    <table>
      <thead>
        <tr><th>Date</th><th>Title</th><th>Category</th><th>Amount</th><th>Actions</th></tr>
      </thead>
      <tbody>
        ${expenses.map(e => `
          <tr>
            <td>${e.date}</td>
            <td><strong>${e.title}</strong>${e.description ? `<br><small style="color:#64748b">${e.description}</small>` : ""}</td>
            <td>${e.category}</td>
            <td>${formatMoney(e.amount ?? (e.amount_paise || 0) / 100)}</td>
            <td><button type="button" class="btn btn-secondary" onclick="deleteExpense(${e.id})">Delete</button></td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

async function deleteExpense(id) {
  await fetch(`/api/expenses/${id}`, { method: "DELETE" });
  loadExpenses();
}

document.addEventListener("DOMContentLoaded", () => {
  const currencySelect = document.getElementById("currencySelect");
  if (currencySelect) {
    currencySelect.value = currentCurrency;
    currencySelect.addEventListener("change", (e) => {
      currentCurrency = e.target.value;
      localStorage.setItem("expense_currency", currentCurrency);
      loadExpenses();
    });
  }

  const dateInput = document.getElementById("expenseDate");
  if (dateInput && !dateInput.value) {
    dateInput.value = new Date().toISOString().split("T")[0];
  }

  document.getElementById("saveBudgetBtn")?.addEventListener("click", async () => {
    const val = parseFloat(document.getElementById("budgetInput").value);
    if (!val || val <= 0) return;
    await fetch("/api/budget", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ monthly_budget: val })
    });
    loadExpenses();
  });

  document.getElementById("expenseForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      title: document.getElementById("title").value.trim(),
      amount: parseFloat(document.getElementById("amount").value),
      category: document.getElementById("category").value,
      date: document.getElementById("expenseDate").value,
      description: document.getElementById("description").value.trim()
    };
    const res = await fetch("/api/expenses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      e.target.reset();
      if (dateInput) dateInput.value = new Date().toISOString().split("T")[0];
      loadExpenses();
    }
  });

  ["searchInput", "filterCategory", "startDate", "endDate"].forEach(id => {
    document.getElementById(id)?.addEventListener("input", loadExpenses);
  });

  document.getElementById("clearFiltersBtn")?.addEventListener("click", () => {
    document.getElementById("searchInput").value = "";
    document.getElementById("filterCategory").value = "All";
    document.getElementById("startDate").value = "";
    document.getElementById("endDate").value = "";
    loadExpenses();
  });

  loadExpenses();
});
