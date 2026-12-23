# Personal Expense Tracker

A simple, responsive web application built for a college student to record daily expenses, categorize spending, track a monthly budget, and identify where their money is going.

## Technologies Used & Why
* **Backend — Python & Flask:** Lightweight, readable, and easy to organize into clean layers (`app.py` for API routes and business rules, `database.py` for SQLite persistence) without heavy setup.
* **Database — SQLite:** Zero-configuration local database that automatically persists data across application restarts.
* **Frontend — HTML5, CSS3, Vanilla JavaScript:** Fast, responsive on both desktop and mobile screens, and requires no separate build step or Node.js server.
* **Decimal Precision:** All monetary values are stored in **integer paise** (e.g., ₹250.50 = `25050` paise) using Python's `Decimal` module to prevent floating-point rounding errors.

## Features Completed
* Add, view (newest date first), edit (without creating duplicates), and delete (with confirmation) expenses.
* Predefined categories: `Food`, `Travel`, `Shopping`, `Bills`, `Entertainment`, `Others`.
* Real-time summary: total spent, total number of expenses, spending by category, and highest spending category.
* Filtering & search: filter by category, search by title, and filter by date range.
* Monthly budget management with live remaining balance and over-budget warning alert.
* Full validation: rejects empty/whitespace-only titles, amounts `<= 0`, and invalid dates.
* Meaningful empty-state message when no expenses exist or match filters.
* Responsive UI for desktop and mobile devices.

## How to Run the Application
1. Clone the repository:
   ```bash
   git clone <your-repo-url>
   cd Expense_Tracker
   ```
2. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
3. Start the server:
   ```bash
   python app.py
   ```
4. Open `http://127.0.0.1:5000` in your browser.

## Assumptions Made
* The application is designed for a single user (a student) tracking expenses in Indian Rupees (₹).
* All expenses in the database contribute to the currently configured monthly budget.
* The default monthly budget is initialized to ₹5,000.00 until updated by the user.
* Dates follow the standard `YYYY-MM-DD` format.

## Known Issues / Incomplete Features
* No known bugs in the core requirements.
* User authentication, multi-month budget history, charts, and CSV export were kept out of scope to prioritize correctness, clean code, and thorough testing within the 48-hour timeframe.

## Independent Thinking Answers
1. **What assumptions did you make while developing the application?**
   I assumed single-user local usage in INR (₹), a single active monthly budget defaulting to ₹5,000, and that editing an existing record should update it in place by its unique `id`.
2. **How would you handle a user entering the same expense twice?**
   Currently, identical entries are allowed (for example, buying lunch twice in a day is realistic). To prevent accidental double-clicks or duplicates, I would disable the submit button while a request is in flight and show a soft confirmation prompt ("A similar expense exists on this date—add anyway?") if title, amount, category, and date match.
3. **What should happen when the monthly budget is reduced below the amount already spent?**
   The app should allow the change without deleting or altering any expenses, immediately recalculate the remaining budget as a negative value (e.g., `-₹500.00`), highlight it in red, and display the over-budget warning banner.
4. **What would you improve if you had another two days?**
   I would add automated `pytest` unit and API tests, month-by-month budget history, a simple spending breakdown chart, CSV export, and pagination for very large expense lists.
5. **What was the most challenging part of the assignment, and how did you resolve it?**
   Preventing floating-point rounding inaccuracies when summing decimal amounts (like `₹10.10 + ₹20.20`). I resolved this by converting every validated input with Python's `Decimal` module and storing amounts in SQLite as integer paise, converting back to rupees only for display.

## Testing Scenarios
| # | Scenario | Input / Action | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|
| 1 | Empty state display | Open app with no recorded expenses | Meaningful empty-state message shown; totals at ₹0.00 | As expected | Pass |
| 2 | Add initial Section 5 expenses | Budget ₹5,000; add Lunch ₹250 (Food), Bus Pass ₹800 (Travel), Movie ₹350 (Entertainment), Groceries ₹1,200 (Food), Internet ₹700 (Bills) | Total ₹3,300.00, Remaining ₹1,700.00, Highest: Food (₹1,450.00) | As expected | Pass |
| 3 | Edit expense without duplicate | Edit Lunch from ₹250 to ₹300 | Still 5 expenses; Total ₹3,350.00, Remaining ₹1,650.00, Food ₹1,500.00 | As expected | Pass |
| 4 | Delete expense with confirmation | Delete Movie (₹350) and confirm | 4 expenses left; Total ₹3,000.00, Remaining ₹2,000.00 | As expected | Pass |
| 5 | Exceed monthly budget | Add ₹3,000 expense | Total ₹6,000.00, Remaining `-₹1,000.00`, red warning banner displayed | As expected | Pass |
| 6 | Input validation | Submit whitespace title or amount `0` / `-50` | Submission blocked with clear inline error message | As expected | Pass |
| 7 | Decimal precision | Add ₹10.10 and ₹20.20 | Total updates accurately by exactly ₹30.30 | As expected | Pass |

## AI Tool Usage Note
I used an AI assistant to help scaffold the Flask/SQLite backend, responsive HTML/CSS/JS frontend, and documentation structure. I set up the environment locally, ran and reviewed each file, and verified the business rules and Section 5 calculations through manual testing.