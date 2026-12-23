# Personal Expense Tracker — RR.devworks

**Live Demo:** [RR.devworks — Personal Expense Tracker](https://personal-expense-tracker-41zg.onrender.com/)  
**Source Code:** [GitHub Repository](https://github.com/RoshithOduruDev/Personal_Expense_Tracker)

A responsive full-stack web application built with **Python (Flask)**, **SQLite**, **HTML5**, **CSS3**, **Vanilla JavaScript**, and **Chart.js** to help track daily expenses, manage a monthly budget, and analyze spending by category.

---

## Testing Scenarios

Tested on the live application with a monthly budget of **₹5,000**.

| # | Scenario | Input / Action | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|
| 1 | Initial Budget & Summary Calculation | Set budget to `₹5,000` and add: Lunch (`Food`, `₹250`), Bus Pass (`Travel`, `₹800`), Movie (`Entertainment`, `₹350`), Groceries (`Food`, `₹1,200`), Internet (`Bills`, `₹700`) | Total Spent = `₹3,300.00`, Remaining = `₹1,700.00`, Highest Category = `Food` (`₹1,450.00`), Count = `5` | Matches expected summary and category totals | Pass |
| 2 | Edit Expense Without Duplicate | Click **Edit** on `Lunch`, change amount from `₹250` to `₹300`, save | Count stays `5` (no duplicate created); Total Spent updates to `₹3,350.00`, Remaining = `₹1,650.00`, `Food` = `₹1,500.00` | Updated in place with accurate totals | Pass |
| 3 | Delete Expense with Confirmation | Click **Delete** on `Movie` (`₹350`) and confirm | `Movie` is removed; Count drops to `4`; Total Spent updates to `₹3,000.00`, Remaining = `₹2,000.00` | Deleted after confirmation; summary recalculated | Pass |
| 4 | Exceed Monthly Budget Warning | Add a new expense of `₹3,000` (e.g., `Laptop Repair`, `Others`) | Total Spent = `₹6,000.00`, Remaining = `-₹1,000.00`, over-budget warning is displayed | Over-budget warning and negative remaining balance shown | Pass |
| 5 | Validation: Zero / Negative Amount | Attempt to add an expense with amount `0` or `-50` | Form/API rejects submission with error: `"Amount must be greater than zero."` | Rejected with `400` / validation error; nothing saved | Pass |
| 6 | Validation: Blank / Spaces-Only Title | Attempt to add an expense with title `"   "` | Rejected with error: `"Expense title cannot be empty or only spaces."` | Rejected cleanly; no blank row added | Pass |
| 7 | Decimal Precision & CSV Export | Add an expense of `₹100.10` and `₹200.20` (`Card`), then click **Export CSV** | Total adds accurately to `₹300.30` (no floating-point drift); CSV includes `Payment Mode` column | Exact `₹300.30` total; CSV downloaded with `Card` saved | Pass |

---

## Author
**Roshith Reddy Oduru** · **RR.devworks**  
[GitHub](https://github.com/RoshithOduruDev/Personal_Expense_Tracker) | [Live Demo](https://personal-expense-tracker-41zg.onrender.com/)
