const CURRENCY_CONFIG = {
  INR: { symbol: "₹", locale: "en-IN", rate: 1 },
  USD: { symbol: "$", locale: "en-US", rate: 0.012 },
  EUR: { symbol: "€", locale: "de-DE", rate: 0.011 },
  GBP: { symbol: "£", locale: "en-GB", rate: 0.0094 },
  AED: { symbol: "د.إ ", locale: "en-AE", rate: 0.044 },
  JPY: { symbol: "¥", locale: "ja-JP", rate: 1.85 }
};

const CATEGORY_COLORS = {
  Bills: "#475569",
  Entertainment: "#ec4899",
  Food: "#ea580c",
  Others: "#92400e",
  Shopping: "#06b6d4",
  Travel: "#0f766e"
};

let currentCurrency = localStorage.getItem("expense_currency") || "INR";
let categoryLimits = JSON.parse(localStorage.getItem("expense_category_limits") || "{}");
let paymentModes = JSON.parse(localStorage.getItem("expense_payment_modes") || "{}");
let isDarkMode = localStorage.getItem("expense_dark_mode") === "true";
let categoryChartInstance = null;
let lastSummary = null;
let lastExpenses = [];

function getCategoryColor(cat) {
  return CATEGORY_COLORS[cat] || "#475569";
}

function hexToRgba(hex, alpha) {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.substring(0, 2), 16);
  const g = parseInt(clean.substring(2, 4), 16);
  const b = parseInt(clean.substring(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function applyDarkMode() {
  document.body.classList.toggle("dark-mode", isDarkMode);
  const btn = document.getElementById("darkModeBtn");
  if (btn) btn.textContent = isDarkMode ? "☀️" : "🌙";
}

function savePaymentModeKey(title, amount, date, mode) {
  const key = `${title}_${amount}_${date}`.toLowerCase();
  paymentModes[key] = mode;
  localStorage.setItem("expense_payment_modes", JSON.stringify(paymentModes));
}

function getPaymentMode(e) {
  const key = `${e.title}_${e.amount}_${e.expense_date}`.toLowerCase();
  return paymentModes[key] || e.payment_mode || "UPI";
}

function setCategoryLimit(cat) {
  const current = categoryLimits[cat] || "";
  const input = prompt(
    `Set monthly limit for ${cat} (in INR).\nLeave blank or enter 0 to remove the limit:`,
    current
  );
  if (input === null) return;
  const trimmed = input.trim();
  if (trimmed === "" || Number(trimmed) <= 0) {
    delete categoryLimits[cat];
  } else {
    const num = parseFloat(trimmed);
    if (isNaN(num) || num <= 0) {
      alert("Please enter a valid positive number.");
      return;
    }
    categoryLimits[cat] = num;
  }
  localStorage.setItem("expense_category_limits", JSON.stringify(categoryLimits));
  if (lastSummary) updateSummaryUI(lastSummary);
}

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

function parseCsvDate(raw) {
  const cleaned = String(raw || "").trim().split(" ")[0];
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) return cleaned;
  const m = cleaned.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return new Date().toISOString().split("T")[0];
}

function parseDelimitedLine(line) {
  if (line.includes("\t")) {
    return line.split("\t").map((c) => c.trim());
  }
  const result = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"' && line[i + 1] === '"') {
      current += '"';
      i++;
    } else if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

async function importRawTextRows(text) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) {
    alert("No rows found.");
    return;
  }

  let added = 0;
  let failed = 0;

  // Skip header if first row looks like titles
  const startIndex = /date|title|category|amount/i.test(lines[0]) ? 1 : 0;

  for (let i = startIndex; i < lines.length; i++) {
    const cols = parseDelimitedLine(lines[i]);
    if (cols.length < 4) {
      failed++;
      continue;
    }

    const payload = {
      expense_date: parseCsvDate(cols[0]),
      title: cols[1] || "Untitled",
      category: cols[2] || "Others",
      amount: parseFloat(String(cols[3]).replace(/[^\d.]/g, "")),
      description: cols[4] || ""
    };

    if (!payload.amount || payload.amount <= 0) {
      failed++;
      continue;
    }

    const res = await fetch("/api/expenses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    if (res.ok) added++;
    else failed++;
  }

  loadExpenses();
  alert(`Import complete! Added: ${added}` + (failed ? `, Skipped: ${failed}` : ""));
}

function renderCategoryChart(categoryTotals) {
  const canvas = document.getElementById("categoryChart");
  const wrapper = document.getElementById("chartWrapper");
  if (!canvas || typeof Chart === "undefined") return;

  const entries = Object.entries(categoryTotals || {}).filter(([, val]) => Number(val) > 0);
  const labels = entries.map(([k]) => k);
  const data = entries.map(([, v]) => Number(v));
  const colors = labels.map((cat) => getCategoryColor(cat));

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
        backgroundColor: colors,
        borderWidth: 2,
        borderColor: isDarkMode ? "#1e293b" : "#ffffff"
      }]
    },
    options: {
      responsive: true,
      plugins: {
        legend: {
          position: "bottom",
          labels: { color: isDarkMode ? "#f1f5f9" : "#334155" }
        }
      }
    }
  });
}

function updateSummaryUI(summary) {
  if (!summary) return;
  lastSummary = summary;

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
    let html = "";
    for (const [cat, rawAmt] of entries) {
      const amt = Number(rawAmt || 0);
      const color = getCategoryColor(cat);
      const limit = Number(categoryLimits[cat] || 0);
      const hasLimit = limit > 0;
      const pct = hasLimit ? Math.min(100, (amt / limit) * 100) : 0;
      const isReached = hasLimit && amt >= limit;
      const isOver = hasLimit && amt > limit;
      const overBy = isOver ? amt - limit : 0;

      const neutralBg = isDarkMode ? "#0f172a" : "#f8fafc";
      const bgStyle = hasLimit
        ? isReached
          ? `background:${color}; color:#ffffff; border-left:5px solid ${color};`
          : `background:linear-gradient(90deg, ${hexToRgba(color, 0.28)} ${pct}%, ${neutralBg} ${pct}%); border-left:5px solid ${color};`
        : `background:${hexToRgba(color, 0.12)}; border-left:5px solid ${color};`;

      const badgeText = isOver
        ? `Over limit! (-${formatMoney(overBy)})`
        : isReached
          ? "Limit reached!"
          : hasLimit
            ? `/ ${formatMoney(limit)}`
            : "+ Limit";

      const badgeStyle = isReached
        ? "background:rgba(255,255,255,0.22); color:#fff; border:1px solid rgba(255,255,255,0.45);"
        : `background:rgba(255,255,255,0.85); color:${color}; border:1px solid ${hexToRgba(color, 0.45)};`;

      html +=
        `<div class="category-row" style="${bgStyle} padding:10px 14px; border-radius:10px; margin-bottom:8px; display:flex; justify-content:space-between; align-items:center; gap:10px; cursor:pointer; transition:all 0.2s ease;" data-limit-cat="${cat}" title="Click to set or edit limit for ${cat}">` +
          `<span style="font-weight:600;">${cat}</span>` +
          `<span style="display:flex; align-items:center; gap:8px;">` +
            `<span style="font-weight:600;">${formatMoney(amt)}</span>` +
            `<span style="${badgeStyle} font-size:11px; font-weight:600; padding:2px 8px; border-radius:999px;">${badgeText}</span>` +
          `</span>` +
        `</div>`;
    }
    breakdown.innerHTML = html;

    breakdown.querySelectorAll("[data-limit-cat]").forEach((row) => {
      row.addEventListener("click", () => {
        setCategoryLimit(row.dataset.limitCat);
      });
    });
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
  const pmEl = document.getElementById("paymentMode");
  if (pmEl) pmEl.value = getPaymentMode(expense);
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
  lastExpenses = expenses;

  if (!expenses.length) {
    list.innerHTML = "<p style='color:#64748b;padding:12px 0;'>No expenses recorded yet.</p>";
    return;
  }

  let rowsHtml = "";
  expenses.forEach((e, index) => {
    const evenBg = isDarkMode ? "#1e293b" : "#ffffff";
    const oddBg = isDarkMode ? "#0f172a" : "#f1f5f9";
    const rowBg = index % 2 === 0 ? evenBg : oddBg;
    const mode = getPaymentMode(e);
    const descHtml = e.description
      ? '<br><small style="color:#64748b">' + e.description + '</small>'
      : "";
    rowsHtml +=
      '<tr style="background-color:' + rowBg + ';">' +
        "<td>" + e.expense_date + "</td>" +
        "<td><strong>" + e.title + "</strong>" + descHtml + "</td>" +
        "<td>" + e.category + "</td>" +
        "<td><span style='font-size:12px;padding:2px 8px;border-radius:6px;background:rgba(37,99,235,0.12);color:#2563eb;font-weight:600;'>" + mode + "</span></td>" +
        "<td>" + formatMoney(e.amount) + "</td>" +
        '<td style="display:flex;gap:6px;">' +
          '<button type="button" class="btn btn-secondary edit-btn" data-id="' + e.id + '">Edit</button>' +
          '<button type="button" class="btn btn-secondary" onclick="deleteExpense(' + e.id + ')">Delete</button>' +
        "</td>" +
      "</tr>";
  });

  list.innerHTML =
    "<table>" +
      "<thead>" +
        "<tr><th>Date</th><th>Title</th><th>Category</th><th>Mode</th><th>Amount</th><th>Actions</th></tr>" +
      "</thead>" +
      "<tbody>" + rowsHtml + "</tbody>" +
    "</table>";

  list.querySelectorAll(".edit-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = Number(btn.dataset.id);
      const found = expenses.find((item) => item.id === id);
      if (found) startEditExpense(found);
    });
  });
}

async function deleteExpense(id) {
  if (!confirm("Are you sure you want to delete this expense?")) return;
  await fetch(`/api/expenses/${id}`, { method: "DELETE" });
  loadExpenses();
}

document.addEventListener("DOMContentLoaded", () => {
  applyDarkMode();

  document.getElementById("darkModeBtn")?.addEventListener("click", () => {
    isDarkMode = !isDarkMode;
    localStorage.setItem("expense_dark_mode", String(isDarkMode));
    applyDarkMode();
    loadExpenses();
  });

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
    const res = await fetch("/api/budget", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ monthly_budget: val })
    });
    if (res.ok) {
      const data = await res.json();
      if (data.summary) updateSummaryUI(data.summary);
    } else {
      const err = await res.json().catch(() => ({}));
      alert(err.error || "Could not save budget.");
    }
  });

  document.getElementById("expenseForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    showFormError("");

    const editId = document.getElementById("expenseId").value;
    const paymentMode = document.getElementById("paymentMode")?.value || "UPI";
    const payload = {
      title: document.getElementById("title").value.trim(),
      amount: parseFloat(document.getElementById("amount").value),
      category: document.getElementById("category").value,
      expense_date: document.getElementById("expenseDate").value,
      description: document.getElementById("description").value.trim()
    };

    const url = editId ? `/api/expenses/${editId}` : "/api/expenses";
    const method = editId ? "PUT" : "POST";

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    if (res.ok) {
      savePaymentModeKey(payload.title, payload.amount, payload.expense_date, paymentMode);
      resetForm();
      loadExpenses();
    } else {
      const err = await res.json().catch(() => ({}));
      showFormError(err.error || "Failed to save expense. Please check all fields.");
    }
  });

  document.getElementById("cancelEditBtn")?.addEventListener("click", resetForm);

  ["searchInput", "filterCategory", "startDate", "endDate"].forEach((id) => {
    document.getElementById(id)?.addEventListener("input", loadExpenses);
  });

  document.getElementById("clearFiltersBtn")?.addEventListener("click", () => {
    document.getElementById("searchInput").value = "";
    document.getElementById("filterCategory").value = "All";
    document.getElementById("startDate").value = "";
    document.getElementById("endDate").value = "";
    loadExpenses();
  });

  document.getElementById("clearAllBtn")?.addEventListener("click", async () => {
    if (!lastExpenses.length) {
      alert("No expenses to clear.");
      return;
    }
    if (!confirm(`Delete ALL ${lastExpenses.length} visible expenses? This cannot be undone.`)) return;
    for (const e of lastExpenses) {
      await fetch(`/api/expenses/${e.id}`, { method: "DELETE" });
    }
    loadExpenses();
  });

  // Paste Table Modal handlers
  const pasteModal = document.getElementById("pasteModal");
  const pasteTextarea = document.getElementById("pasteTextarea");

  document.getElementById("pasteBulkBtn")?.addEventListener("click", () => {
    if (pasteModal) pasteModal.classList.remove("hidden");
    if (pasteTextarea) pasteTextarea.focus();
  });

  document.getElementById("closePasteModalBtn")?.addEventListener("click", () => {
    if (pasteModal) pasteModal.classList.add("hidden");
  });

  document.getElementById("submitPasteBtn")?.addEventListener("click", async () => {
    const text = pasteTextarea?.value || "";
    if (!text.trim()) return;
    if (pasteModal) pasteModal.classList.add("hidden");
    await importRawTextRows(text);
    if (pasteTextarea) pasteTextarea.value = "";
  });

  // CSV Import handlers
  const importBtn = document.getElementById("importCsvBtn");
  const importInput = document.getElementById("importCsvInput");

  importBtn?.addEventListener("click", () => {
    if (importInput) {
      importInput.value = "";
      importInput.click();
    }
  });

  importInput?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    await importRawTextRows(text);
  });

  loadExpenses();
});
