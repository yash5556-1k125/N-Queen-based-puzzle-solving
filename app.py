from flask import Flask, jsonify, request, render_template

app = Flask(__name__)

# ── N-Queens core logic ──────────────────────────────────────────

def is_safe(queens, col, row):
    """Check if placing a queen at (col, row) is safe given existing queens."""
    for c, r in enumerate(queens):
        if r == -1:
            continue
        if r == row:
            return False
        if abs(r - row) == abs(c - col):
            return False
    return True


def solve_nqueens(n):
    """Return the first valid N-Queens solution as a list where index=col, value=row."""
    queens = [-1] * n

    def backtrack(col):
        if col == n:
            return True
        for row in range(n):
            if is_safe(queens, col, row):
                queens[col] = row
                if backtrack(col + 1):
                    return True
                queens[col] = -1
        return False

    backtrack(0)
    return queens


def validate_placement(n, queens, col, row):
    """
    Check if placing a queen at (col, row) is safe.
    queens: list of length n, queens[c] = row placed (-1 if none).
    """
    temp = list(queens)
    temp[col] = -1          # ignore any existing queen in same col for check
    return is_safe(temp, col, row)


# ── Routes ──────────────────────────────────────────────────────

@app.route('/')
def index():
    return render_template('index.html')


@app.route('/api/check', methods=['POST'])
def check_placement():
    """
    POST body: { n, queens, col, row }
    Returns:   { safe: bool }
    """
    data = request.get_json()
    n      = int(data['n'])
    queens = [int(x) for x in data['queens']]
    col    = int(data['col'])
    row    = int(data['row'])

    safe = validate_placement(n, queens, col, row)
    return jsonify({'safe': safe})


@app.route('/api/solution', methods=['GET'])
def get_solution():
    """
    GET ?n=6
    Returns: { solution: [row0, row1, ...] }
    """
    n = int(request.args.get('n', 8))
    if not (4 <= n <= 14):
        return jsonify({'error': 'n must be between 4 and 14'}), 400

    solution = solve_nqueens(n)
    return jsonify({'solution': solution})


if __name__ == '__main__':
    app.run(debug=True)
