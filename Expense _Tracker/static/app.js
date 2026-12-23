function parseCsvDate(raw) {
    const cleaned = String(raw || "").trim().split(" ")[0]; // strips "(Yesterday)" etc.
    if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) return cleaned;
    const m = cleaned.match(/^(\d{2})-(\d{2})-(\d{4})$/);
    if (m) return `${m[3]}-${m[2]}-${m[1]}`; // DD-MM-YYYY -> YYYY-MM-DD
    return new Date().toISOString().split("T")[0];
  }

  function parseCsvLine(line) {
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
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (lines.length < 2) {
      alert("CSV file appears to be empty or missing rows.");
      return;
    }

    let added = 0;
    let failed = 0;

    // Skip header row (index 0)
    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvLine(lines[i]);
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
  });
