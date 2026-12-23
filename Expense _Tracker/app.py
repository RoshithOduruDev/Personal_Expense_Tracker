import csv
import io
from datetime import datetime
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from flask import Flask, Response, jsonify, render_template, request
from database import get_connection, init_db

app = Flask(__name__)

CATEGORIES = ["Food", "Travel", "Shopping", "Bills", "Entertainment", "Others"]
PAYMENT_MODES = ["UPI", "Cash", "Card", "Bank Transfer"]


def ensure_payment_mode_column():
    """Safely add payment_mode column to existing expenses table if missing."""
    with get_connection() as conn:
        cols = [row["name"] for row in conn.execute("PRAGMA table_info(expenses)").fetchall()]
        if "payment_mode" not in cols:
            conn.execute(
                "ALTER TABLE expenses ADD COLUMN payment_mode TEXT NOT NULL DEFAULT 'UPI'"
            )
            conn.commit()


def to_paise(raw_value):
    """Safely convert a currency input to integer paise (> 0)."""
    if raw_value is None or str(raw_value).strip() == "":
        raise ValueError("Amount is required.")
    try:
        amount = Decimal(str(raw_value).strip())
    except InvalidOperation:
        raise ValueError("Amount must be a valid number.")
    if amount <= 0:
        raise ValueError("Amount must be greater than zero.")
    return int((amount * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def from_paise(paise):
    return round(paise / 100.0, 2)


def validate_date(date_str):
    if not date_str or not str(date_str).strip():
        raise ValueError("Expense date is required.")
    try:
        datetime.strptime(date_str.strip(), "%Y-%m-%d")
        return date_str.strip()
    except ValueError:
        raise ValueError("Invalid date format. Use YYYY-MM-DD.")


def validate_expense_payload(data):
    title = str(data.get("title", "")).strip()
    if not title:
        raise ValueError("Expense title cannot be empty or only spaces.")

    amount_paise = to_paise(data.get("amount"))

    category = str(data.get("category", "")).strip()
    if category not in CATEGORIES:
        raise ValueError(f"Category must be one of: {', '.join(CATEGORIES)}.")

    expense_date = validate_date(data.get("expense_date") or data.get("date"))
    description = str(data.get("description", "")).strip()

    payment_mode = str(data.get("payment_mode", "UPI")).strip() or "UPI"
    if payment_mode not in PAYMENT_MODES:
        payment_mode = "UPI"

    return {
        "title": title,
        "amount_paise": amount_paise,
        "category": category,
        "expense_date": expense_date,
        "description": description,
        "payment_mode": payment_mode,
    }


def serialize_expense(row):
    keys = row.keys()
    return {
        "id": row["id"],
        "title": row["title"],
        "amount": from_paise(row["amount_paise"]),
        "category": row["category"],
        "expense_date": row["expense_date"],
        "description": row["description"] or "",
        "payment_mode": row["payment_mode"] if "payment_mode" in keys and row["payment_mode"] else "UPI",
    }


def get_budget_paise(conn):
    row = conn.execute(
        "SELECT value FROM settings WHERE key = 'monthly_budget_paise'"
    ).fetchone()
    return int(row["value"]) if row else 500000


def build_summary(conn):
    rows = conn.execute(
        "SELECT category, SUM(amount_paise) AS total_paise, COUNT(*) AS count "
        "FROM expenses GROUP BY category"
    ).fetchall()

    category_totals = {cat: 0 for cat in CATEGORIES}
    total_paise = 0
    total_count = 0

    for row in rows:
        cat = row["category"]
        if cat in category_totals:
            category_totals[cat] = row["total_paise"]
        total_paise += row["total_paise"]
        total_count += row["count"]

    highest_category = None
    highest_paise = 0
    for cat, val in category_totals.items():
        if val > highest_paise:
            highest_paise = val
            highest_category = cat

    budget_paise = get_budget_paise(conn)
    remaining_paise = budget_paise - total_paise

    return {
        "total_spent": from_paise(total_paise),
        "total_count": total_count,
        "monthly_budget": from_paise(budget_paise),
        "remaining_budget": from_paise(remaining_paise),
        "is_over_budget": remaining_paise < 0,
        "over_budget_by": from_paise(abs(remaining_paise)) if remaining_paise < 0 else 0.0,
        "category_totals": {k: from_paise(v) for k, v in category_totals.items()},
        "highest_category": highest_category,
        "highest_amount": from_paise(highest_paise),
    }


@app.route("/")
def index():
    return render_template("index.html", categories=CATEGORIES)


@app.route("/api/expenses", methods=["GET"])
def list_expenses():
    category = request.args.get("category", "").strip()
    search = request.args.get("search", "").strip()
    start_date = request.args.get("start_date", "").strip()
    end_date = request.args.get("end_date", "").strip()

    query = "SELECT * FROM expenses WHERE 1=1"
    params = []

    if category and category != "All":
        query += " AND category = ?"
        params.append(category)

    if search:
        query += " AND LOWER(title) LIKE ?"
        params.append(f"%{search.lower()}%")

    if start_date:
        query += " AND expense_date >= ?"
        params.append(start_date)

    if end_date:
        query += " AND expense_date <= ?"
        params.append(end_date)

    query += " ORDER BY expense_date DESC, id DESC"

    with get_connection() as conn:
        rows = conn.execute(query, params).fetchall()
        summary = build_summary(conn)

    return jsonify({
        "expenses": [serialize_expense(r) for r in rows],
        "summary": summary,
    })


@app.route("/api/expenses", methods=["POST"])
def add_expense():
    data = request.get_json(silent=True) or {}
    try:
        cleaned = validate_expense_payload(data)
    except ValueError as err:
        return jsonify({"error": str(err)}), 400

    with get_connection() as conn:
        cur = conn.execute(
            """
            INSERT INTO expenses (title, amount_paise, category, expense_date, description, payment_mode)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                cleaned["title"],
                cleaned["amount_paise"],
                cleaned["category"],
                cleaned["expense_date"],
                cleaned["description"],
                cleaned["payment_mode"],
            ),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM expenses WHERE id = ?", (cur.lastrowid,)).fetchone()
        summary = build_summary(conn)

    return jsonify({"expense": serialize_expense(row), "summary": summary}), 201


@app.route("/api/expenses/<int:expense_id>", methods=["PUT"])
def update_expense(expense_id):
    data = request.get_json(silent=True) or {}
    try:
        cleaned = validate_expense_payload(data)
    except ValueError as err:
        return jsonify({"error": str(err)}), 400

    with get_connection() as conn:
        existing = conn.execute("SELECT id FROM expenses WHERE id = ?", (expense_id,)).fetchone()
        if not existing:
            return jsonify({"error": "Expense not found."}), 404

        conn.execute(
            """
            UPDATE expenses
            SET title = ?, amount_paise = ?, category = ?, expense_date = ?, description = ?, payment_mode = ?
            WHERE id = ?
            """,
            (
                cleaned["title"],
                cleaned["amount_paise"],
                cleaned["category"],
                cleaned["expense_date"],
                cleaned["description"],
                cleaned["payment_mode"],
                expense_id,
            ),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM expenses WHERE id = ?", (expense_id,)).fetchone()
        summary = build_summary(conn)

    return jsonify({"expense": serialize_expense(row), "summary": summary})


@app.route("/api/expenses/<int:expense_id>", methods=["DELETE"])
def delete_expense(expense_id):
    with get_connection() as conn:
        cur = conn.execute("DELETE FROM expenses WHERE id = ?", (expense_id,))
        conn.commit()
        if cur.rowcount == 0:
            return jsonify({"error": "Expense not found."}), 404
        summary = build_summary(conn)

    return jsonify({"deleted_id": expense_id, "summary": summary})


@app.route("/api/budget", methods=["PUT", "POST"])
def update_budget():
    data = request.get_json(silent=True) or {}
    try:
        budget_paise = to_paise(data.get("monthly_budget"))
    except ValueError as err:
        return jsonify({"error": str(err)}), 400

    with get_connection() as conn:
        conn.execute(
            "INSERT INTO settings (key, value) VALUES ('monthly_budget_paise', ?) "
            "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            (str(budget_paise),),
        )
        conn.commit()
        summary = build_summary(conn)

    return jsonify({"summary": summary})


@app.route("/api/export", methods=["GET"])
def export_expenses():
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT expense_date, title, category, payment_mode, amount_paise, description "
            "FROM expenses ORDER BY expense_date DESC, id DESC"
        ).fetchall()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["Date", "Title", "Category", "Payment Mode", "Amount", "Description"])
    for r in rows:
        writer.writerow([
            r["expense_date"],
            r["title"],
            r["category"],
            r["payment_mode"] or "UPI",
            f"{from_paise(r['amount_paise']):.2f}",
            r["description"] or "",
        ])

    return Response(
        output.getvalue(),
        mimetype="text/csv",
        headers={"Content-Disposition": "attachment; filename=expenses.csv"},
    )


init_db()
ensure_payment_mode_column()

if __name__ == "__main__":
    app.run(debug=True)
