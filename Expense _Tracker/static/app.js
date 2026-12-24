function checkAndNotifyLimits(summary, affectedCategory = null) {
  if (!summary) return;

  const totalSpent = Number(summary.total_spent || 0);
  const budget = Number(summary.monthly_budget || 0);

  if (budget > 0) {
    const rawPct = (totalSpent / budget) * 100;
    const isExact100 = Math.abs(totalSpent - budget) < 0.005;
    const pct = totalSpent > budget ? Math.round(rawPct) : Math.min(99, Math.floor(rawPct));
    const remainingPct = Math.max(1, 100 - pct);

    if (totalSpent > budget && !isExact100) {
      showToast(
        `Monthly Budget · Limit exceeded by ${formatMoney(totalSpent - budget)}.`,
        { type: "danger" }
      );
    } else if (isExact100) {
      showToast(
        `Monthly Budget · Limit reached (100%). Further spending will exceed your budget.`,
        { type: "warning" }
      );
    } else if (rawPct >= 80) {
      showToast(
        `Monthly Budget · Just ${remainingPct}% left before reaching your limit (${formatMoney(budget - totalSpent)} remaining).`,
        { type: "warning" }
      );
    }
  }

  if (affectedCategory) {
    const catLimit = Number(categoryLimits[affectedCategory] || 0);
    const catSpent = Number((summary.category_totals || {})[affectedCategory] || 0);
    if (catLimit > 0) {
      const catColor = getCategoryColor(affectedCategory);
      const rawCatPct = (catSpent / catLimit) * 100;
      const isExactCat100 = Math.abs(catSpent - catLimit) < 0.005;
      const catPct = catSpent > catLimit ? Math.round(rawCatPct) : Math.min(99, Math.floor(rawCatPct));
      const catRemainingPct = Math.max(1, 100 - catPct);

      if (catSpent > catLimit && !isExactCat100) {
        showToast(
          `${affectedCategory} · Limit exceeded by ${formatMoney(catSpent - catLimit)}.`,
          { type: "danger", color: catColor }
        );
      } else if (isExactCat100) {
        showToast(
          `${affectedCategory} · Limit reached (100%). Full allocation utilised.`,
          { type: "warning", color: catColor }
        );
      } else if (rawCatPct >= 80) {
        showToast(
          `${affectedCategory} · Just ${catRemainingPct}% remaining — nearing your limit (${formatMoney(catLimit - catSpent)} left).`,
          { type: "warning", color: catColor }
        );
      }
    }
  }
}
