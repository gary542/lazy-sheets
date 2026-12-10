export const roles = ["text", "date", "income", "expense", "category"];
export function blankSheet(name = "Untitled sheet") {
  return {
    name,
    columns: [
      { name: "Date", role: "date", width: 140 },
      { name: "Description", role: "text", width: 300 },
      { name: "Category", role: "category", width: 170 },
      { name: "Income", role: "income", width: 140 },
      { name: "Outgoing", role: "expense", width: 140 },
    ],
    rows: Array.from({ length: 8 }, () => ["", "", "", "", ""]),
  };
}
export function sampleSheet() {
  return {
    ...blankSheet("Business overview"),
    rows: [
      [
        "2026-12-01",
        "Website design · Oak & Olive\nFinal payment for the new booking website and handover session.",
        "Client work",
        "1450",
        "",
      ],
      [
        "2026-12-02",
        "Monthly hosting and domain renewals",
        "Software",
        "",
        "48",
      ],
      [
        "2026-12-03",
        "Workshop · Getting started with AI\nA practical afternoon with the team, including follow-up resources.",
        "Training",
        "650",
        "",
      ],
      ["2026-12-04", "Design software subscription", "Software", "", "24"],
      ["2026-12-05", "Website care plan · December", "Recurring", "180", ""],
      [
        "2026-12-06",
        "Microphone and desk stand for recording tutorials",
        "Equipment",
        "",
        "89.99",
      ],
      ["2026-12-08", "Consultation · Workflow review", "Consulting", "250", ""],
      ["2026-12-09", "Travel to client workshop", "Travel", "", "32.5"],
      ["", "", "", "", ""],
      ["", "", "", "", ""],
    ],
  };
}
export function moneyCents(value) {
  const raw = String(value).trim();
  if (!raw) return 0;
  const s = raw.replace(/^(-?)£\s*/, "$1");
  if (!/^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(s)) return null;
  const n = Math.round(Number(s.replaceAll(",", "")) * 100);
  return Number.isSafeInteger(n) && Math.abs(n) <= 1e10 ? n : null;
}
export function metrics(sheet) {
  let income = 0,
    expense = 0;
  const invalid = [];
  const categories = {};
  let records = 0;
  sheet.rows.forEach((row, r) => {
    if (row.some((x) => x.trim())) records++;
    sheet.columns.forEach((c, i) => {
      if (!["income", "expense"].includes(c.role)) return;
      const n = moneyCents(row[i] || "");
      if (n === null) {
        invalid.push(`${String.fromCharCode(65 + i)}${r + 1}`);
        return;
      }
      if (c.role === "income") income += n;
      else {
        expense += n;
        const cat =
          row[sheet.columns.findIndex((c) => c.role === "category")] ||
          "Uncategorised";
        categories[cat] = (categories[cat] || 0) + n;
      }
    });
  });
  return {
    income,
    expense,
    profit: income - expense,
    margin: income ? ((income - expense) / income) * 100 : null,
    records,
    invalid,
    categories,
  };
}
export const currency = (cents) =>
  new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(
    cents / 100,
  );
export function safeCSV(sheet) {
  const escape = (s) =>
    '"' +
    String(/^[\s]*[=+\-@\t\r]/.test(String(s)) ? "'" + s : s).replaceAll(
      '"',
      '""',
    ) +
    '"';
  return (
    "\uFEFF" +
    [sheet.columns.map((c) => c.name), ...sheet.rows]
      .map((r) => r.map(escape).join(","))
      .join("\r\n")
  );
}
export function parseCSV(input) {
  const rows = [];
  let row = [],
    cell = "",
    quoted = false;
  const s = input.replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '"') {
      if (quoted && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (quoted) quoted = false;
      else if (cell === "") quoted = true;
      else throw Error("Invalid CSV quote.");
    } else if (c === "," && !quoted) {
      row.push(cell);
      cell = "";
    } else if ((c === "\n" || c === "\r") && !quoted) {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (quoted) throw Error("Unclosed CSV quote.");
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  if (!rows.length) throw Error("The CSV is empty.");
  return rows;
}
// Deliberately small, safe formula grammar: arithmetic, A1 references and SUM ranges. Never eval.
export function evaluateCell(sheet, r, c, trail = new Set()) {
  const raw = sheet.rows[r]?.[c] ?? "";
  if (!raw.startsWith("=")) return raw;
  const key = `${r}:${c}`;
  if (trail.has(key)) return "#CYCLE!";
  if (trail.size > 100) return "#LIMIT!";
  const next = new Set(trail).add(key);
  try {
    let expr = raw.slice(1).toUpperCase();
    const ref = (t) => {
      const m = /^([A-Z])([1-9]\d*)$/.exec(t);
      if (!m) throw Error();
      const rr = +m[2] - 1,
        cc = m[1].charCodeAt(0) - 65;
      if (rr >= sheet.rows.length || cc >= sheet.columns.length) throw Error();
      const value = evaluateCell(sheet, rr, cc, next);
      if (String(value).startsWith("#")) throw Error();
      if (value === "") return 0;
      const n = Number(value);
      if (!Number.isFinite(n)) throw Error();
      return n;
    };
    expr = expr.replace(
      /SUM\(([A-Z][1-9]\d*):([A-Z][1-9]\d*)\)/g,
      (_, a, b) => {
        const ca = a.charCodeAt(0),
          cb = b.charCodeAt(0),
          ra = +a.slice(1),
          rb = +b.slice(1);
        if (
          ca > cb ||
          ra > rb ||
          rb > sheet.rows.length ||
          cb - 65 >= sheet.columns.length
        )
          throw Error();
        let n = 0;
        for (let y = ra; y <= rb; y++)
          for (let x = ca; x <= cb; x++) n += ref(String.fromCharCode(x) + y);
        return String(n);
      },
    );
    expr = expr.replace(/[A-Z][1-9]\d*/g, ref);
    const tokens = expr.match(/(?:\d+(?:\.\d*)?|\.\d+)|[()+\-*/]/g) || [];
    if (tokens.join("") !== expr.replace(/\s/g, "")) throw Error();
    let p = 0;
    const factor = () => {
      if (tokens[p] === "-") {
        p++;
        return -factor();
      }
      if (tokens[p] === "+") {
        p++;
        return factor();
      }
      if (tokens[p] === "(") {
        p++;
        const n = sum();
        if (tokens[p++] !== ")") throw Error();
        return n;
      }
      const t = tokens[p++];
      if (!t || !/^\d|^\./.test(t)) throw Error();
      return Number(t);
    };
    const product = () => {
      let n = factor();
      while (["*", "/"].includes(tokens[p])) {
        const op = tokens[p++],
          b = factor();
        n = op === "*" ? n * b : n / b;
      }
      return n;
    };
    const sum = () => {
      let n = product();
      while (["+", "-"].includes(tokens[p])) {
        const op = tokens[p++],
          b = product();
        n = op === "+" ? n + b : n - b;
      }
      return n;
    };
    const result = sum();
    if (p !== tokens.length || !Number.isFinite(result)) throw Error();
    return String(Math.round(result * 1e10) / 1e10);
  } catch {
    return "#ERROR!";
  }
}
export function resolvedSheet(sheet) {
  return {
    ...sheet,
    rows: sheet.rows.map((row, r) =>
      row.map((_, c) => evaluateCell(sheet, r, c)),
    ),
  };
}
