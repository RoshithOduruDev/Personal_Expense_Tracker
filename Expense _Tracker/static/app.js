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

function showFormError(msg) {
  const el = document.getElementById("formError");
  if (!el) return;
  if (!msg) {
    el.textContent = "";
    el.classList.add("hidden");
  } else {
    el.textContent = msg;
    el.classList.remove("hidden");
  }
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
  const totalSpent = Number(summary.total_spent || 0);
  const budget = Number(summary.monthly_budget || 0);
  const remaining = Number(summary.remaining_budget ?? (budget - totalSpent));

  document.getElementById("totalSpent").textContent = formatMoney(totalSpent);
  document.getElementById("remainingBudget").textContent = formatMoney(remaining);
  document.getElementById("totalCount").textContent = summary.total_count ?? 0;

  const budgetInput = document.getElementById("budgetInput");
  if (budgetInput && budget > 0) budgetInput.value = budget.toFixed(2);

  const warningEl = document.getElementById("budgetWarning");
  if (warningEl) {
    if (summary.is_over_budget) {
      warningEl.textContent = `Over budget by ${formatMoney(summary.over_budget_by)}!`;
      warningEl.classList.remove("hidden");
    } else {
      warningEl.classList.add("hidden");
    }
  }

  const byCat = summary.category_totals || {};
  const breakdown = document.getElementById("categoryBreakdown");
  if (breakdown) {
    const entries = Object.entries(byCat);
    breakdown.innerHTML = entries.map(([cat, amt]) => {
      return `<div class="category-row"><span>${cat}</span><span>${formatMoney(Number(amt))}</span></div>`;
    }).join("");
  }

  const topCat = summary.highest_category
    ? `${summary.highest_category} (${formatMoney(summary.highest_amount)})`
    : "—";
  document.getElementById("highestCategory").textContent = topCat;

  renderCategoryChart(byCat);
}

function startEditExpense(expense) {
  document.getElementById("expenseId").value = expense.id;
  document.getElementById("title").value = expense.title;
  document.getElementById("amount").value = expense.amount;
  document.getElementById("category").value = expense.category;
  document.getElementById("expenseDate").value = expense.expense_date;
  document.getElementById("description").value = expense.description || "";
  document.getElementById("formHeading").textContent = "Edit Expense";
  document.getElementById("submitBtn").textContent = "Update Expense";
  document.getElementById("cancelEditBtn").classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function resetForm() {
  const form = document.getElementById("expenseForm");
  if (form) form.reset();
  document.getElementById("expenseId").value = "";
  const dateInput = document.getElementById("expenseDate");
  if (dateInput) dateInput.value = new Date().toISOString().split("T")[0];
  document.getElementById("formHeading").textContent = "Add New Expense";
  document.getElementById("submitBtn").textContent = "Add Expense";
  document.getElementById("cancelEditBtn").classList.add("hidden");
  showFormError("");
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
            <td>${e.expense_date}</td>
            <td><strong>${e.title}</strong>${e.description ? `<br><small style="color:#64748b">${e.description}</small>` : ""}</td>
            <td>${e.category}</td>
            <td>${formatMoney(e.amount)}</td>
            <td style="display:flex;gap:6px;">
              <button type="button" class="btn btn-secondary edit-btn" data-id="${e.id}">Edit</button>
              <button type="button" class="btn btn-secondary"
