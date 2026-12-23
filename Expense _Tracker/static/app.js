const formatINR = (amount) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);

const el = (id) => document.getElementById(id);

const form = el("expenseForm");
const formError = el("formError");
const budgetWarning = el("budgetWarning");
const expenseList = el("expenseList");
const categoryBreakdown = el("categoryBreakdown");

function setTodayDefault() {
  const today = new Date().toISOString().split("T")[0];
  el("expenseDate").value = today;
}

function showFormError(message) {
  formError.textContent = message;
  formError.classList.remove("hidden");
}

function clearFormError() {
  formError.textContent = "";
  formError.classList.add("hidden");
}

function renderSummary(summary) {
  el("budgetInput").value = summary.monthly_budget.toFixed(2);
  el("totalSpent").textContent = formatINR(summary.total_spent);
  el("totalCount").textContent = summary.total_count;

  const remainingEl = el("remainingBudget");
  remainingEl.textContent = formatINR(summary.remaining_budget);
  remainingEl.classList.toggle("over-budget", summary.is_over_budget);
  remainingEl.classList.toggle("ok-budget", !summary.is_over_budget);

  el("highestCategory").textContent = summary.highest_category
    ? `${summary.highest_category} (${formatINR(summary.highest_amount)})`
    : "—";

  if (summary.is_over_budget) {
    budgetWarning.textContent = `Warning: You have exceeded your monthly budget by ${formatINR(summary.over_budget_by)}.`;
    budgetWarning.classList.remove("hidden");
  } else {
    budgetWarning.classList.add("hidden");
  }

  categoryBreakdown.innerHTML = Object.entries(summary.category_totals)
    .map(
      ([cat, amount]) => `
        <div class="category-item">
          <span>${cat}</span>
          <span class="cat-amount">${formatINR(amount)}</span>
        </div>
      `
    )
    .join("");
}

function renderExpenses(expenses) {
  if (!expenses.length) {
    expenseList.innerHTML = `
      <div class="empty-state">
        <p><strong>No expenses found.</strong></p>
        <p>Add your first expense above or clear the active filters to view recorded expenses.</p>
      </div>
    `;
    return;
  }

  const rows = expenses
    .map(
      (exp) => `
        <tr>
          <td>${exp.expense_date}</td>
          <td>
            <strong>${escapeHtml(exp.title)}</strong>
            ${exp.description ? `<div class="subtitle" style="font-size:0.82rem">${escapeHtml(exp.description)}</div>` : ""}
          </td>
          <td><span class="badge">${escapeHtml(exp.category)}</span></td>
          <td><strong>${formatINR(exp.amount)}</strong></td>
          <td>
            <div class="actions-cell">
              <button type="button" class="btn btn-secondary btn-sm" onclick="startEdit(${encodeURIComponent(JSON.stringify(exp))})">Edit</button>
              <button type="button" class="btn btn-danger btn-sm" onclick="deleteExpense(${exp.id}, '${escapeHtml(exp.title).replace(/'/g, "\\'")}')">Delete</button>
            </div>
          </td>
        </tr>
      `
    )
    .join("");

  expenseList.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Date</th>
          <th>Title</th>
          <th>Category</th>
          <th>Amount</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

async function fetchExpenses() {
  const params = new URLSearchParams();
  const category = el("filterCategory").value;
  const search = el("searchInput").value.trim();
  const startDate = el("startDate").value;
  const endDate = el("endDate").value;

  if (category && category !== "All") params.append("category", category);
  if (search) params.append("search", search);
  if (startDate) params.append("start_date", startDate);
  if (endDate) params.append("end_date", endDate);

  const res = await fetch(`/api/expenses?${params.toString()}`);
  const data = await res.json();
  renderExpenses(data.expenses);
  renderSummary(data.summary);
}

function resetForm() {
  form.reset();
  el("expenseId").value = "";
  el("formHeading").textContent = "Add New Expense";
  el("submitBtn").textContent = "Add Expense";
  el("cancelEditBtn").classList.add("hidden");
  clearFormError();
  setTodayDefault();
}

window.startEdit = (encoded) => {
  const exp = JSON.parse(decodeURIComponent(encoded));
  el("expenseId").value = exp.id;
  el("title").value = exp.title;
  el("amount").value = exp.amount.toFixed(2);
  el("category").value = exp.category;
  el("expenseDate").value = exp.expense_date;
  el("description").value = exp.description || "";
  el("formHeading").textContent = "Edit Expense";
  el("submitBtn").textContent = "Update Expense";
  el("cancelEditBtn").classList.remove("hidden");
  clearFormError();
  window.scrollTo({ top: 0, behavior: "smooth" });
};

window.deleteExpense = async (id, title) => {
  if (!confirm(`Are you sure you want to delete "${title}"?`)) return;
  const res = await fetch(`/api/expenses/${id}`, { method: "DELETE" });
  if (res.ok) {
    fetchExpenses();
  }
};

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearFormError();

  const payload = {
    title: el("title").value.trim(),
    amount: el("amount").value,
    category: el("category").value,
    expense_date: el("expenseDate").value,
    description: el("description").value.trim(),
  };

  if (!payload.title) return showFormError("Expense title cannot be empty or only spaces.");
  if (!payload.amount || Number(payload.amount) <= 0)
    return showFormError("Expense amount must be greater than zero.");
  if (!payload.expense_date) return showFormError("Please select a valid date.");

  const id = el("expenseId").value;
  const url = id ? `/api/expenses/${id}` : "/api/expenses";
  const method = id ? "PUT" : "POST";

  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const data = await res.json();
  if (!res.ok) {
    return showFormError(data.error || "Could not save expense.");
  }

  resetForm();
  fetchExpenses();
});

el("cancelEditBtn").addEventListener("click", resetForm);

el("saveBudgetBtn").addEventListener("click", async () => {
  const value = el("budgetInput").value;
  const res = await fetch("/api/budget", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ monthly_budget: value }),
  });
  const data = await res.json();
  if (!res.ok) {
    alert(data.error || "Invalid budget amount.");
    return;
  }
  renderSummary(data.summary);
});

["searchInput", "filterCategory", "startDate", "endDate"].forEach((id) => {
  el(id).addEventListener("input", fetchExpenses);
  el(id).addEventListener("change", fetchExpenses);
});

el("clearFiltersBtn").addEventListener("click", () => {
  el("searchInput").value = "";
  el("filterCategory").value = "All";
  el("startDate").value = "";
  el("endDate").value = "";
  fetchExpenses();
});

setTodayDefault();
fetchExpenses();