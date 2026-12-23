import csv
import io
from flask import Response

@app.route("/api/export")
def export_csv():
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT date, title, category, amount_paise, description FROM expenses ORDER BY date DESC"
        ).fetchall()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["Date", "Title", "Category", "Amount (INR)", "Description"])
    for row in rows:
        amount = f"{row['amount_paise'] / 100:.2f}"
        writer.writerow([row["date"], row["title"], row["category"], amount, row["description"] or ""])

    return Response(
        output.getvalue(),
        mimetype="text/csv",
        headers={"Content-Disposition": "attachment; filename=expenses_export.csv"},
    )

init_db()

if __name__ == "__main__":
    app.run(debug=True)
