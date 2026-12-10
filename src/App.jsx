import "@fontsource/dm-sans/400.css";
import "@fontsource/dm-sans/500.css";
import "@fontsource/dm-sans/600.css";
import "@fontsource/manrope/600.css";
import "@fontsource/manrope/700.css";
import React, { useState, useEffect, useRef, useLayoutEffect } from "react";

import {
  Grid2X2,
  Plus,
  Download,
  Upload,
  Smartphone,
  Sparkles,
  ArrowUpRight,
  ArrowDownRight,
  Leaf,
  ChevronDown,
  Settings2,
  Search,
  MessageCircle,
  Send,
  Mic,
  Volume2,
  X,
  LogOut,
  Save,
  Check,
  Undo2,
  Trash2,
  PanelRightClose,
  Menu,
} from "lucide-react";
import QRCode from "qrcode";
import {
  blankSheet,
  sampleSheet,
  metrics,
  currency,
  safeCSV,
  parseCSV,
  evaluateCell,
  resolvedSheet,
  roles,
} from "./core.js";
import "./style.css";
let csrf = "";
async function api(path, options = {}) {
  const response = await fetch("/api" + path, {
    credentials: "same-origin",
    ...options,
    headers: {
      "Content-Type": "application/json",
      "X-CSRF-Token": csrf,
      ...options.headers,
    },
  });
  const data = await response.json();
  if (!response.ok) throw Error(data.error || "Request failed.");
  if (data.csrf) csrf = data.csrf;
  return data;
}
function download(content, type, name) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function Cell({ value, label, onChange, onFocus, display }) {
  const ref = useRef();
  const [editing, setEditing] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    const resize = () => {
      el.style.height = "0px";
      el.style.height = el.scrollHeight + "px";
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el.parentElement);
    return () => observer.disconnect();
  }, [value, display, editing]);
  return (
    <>
      <span className="print-value">{display}</span>
      <textarea
        ref={ref}
        aria-label={label}
        rows={1}
        value={editing ? value : display}
        spellCheck={false}
        onFocus={() => {
          setEditing(true);
          onFocus();
        }}
        onBlur={() => setEditing(false)}
        onChange={(e) => onChange(e.target.value)}
        maxLength={5000}
      />
    </>
  );
}
function Modal({ title, onClose, children }) {
  const ref = useRef();
  useEffect(() => {
    const old = document.activeElement;
    ref.current?.focus();
    const key = (e) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab") {
        const items = [
          ...ref.current.querySelectorAll("button,a,input,select,textarea"),
        ].filter((x) => !x.disabled);
        const first = items[0],
          last = items.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      old?.focus();
    };
  }, []);
  return (
    <div
      className="veil"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        ref={ref}
      >
        <header>
          <h2>{title}</h2>
          <button className="icon" onClick={onClose} aria-label="Close dialog">
            <X size={20} />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}
export function App() {
  const [user, setUser] = useState(null),
    [config, setConfig] = useState({}),
    [sheet, setSheet] = useState(sampleSheet),
    [list, setList] = useState([]),
    [dirty, setDirty] = useState(false),
    [busy, setBusy] = useState(false),
    [modal, setModal] = useState(null),
    [message, setMessage] = useState(""),
    [authMode, setAuthMode] = useState("register"),
    [assistant, setAssistant] = useState(true),
    [sidebar, setSidebar] = useState(false),
    [query, setQuery] = useState(""),
    [active, setActive] = useState([0, 0]),
    [history, setHistory] = useState([]),
    [question, setQuestion] = useState(""),
    [consent, setConsent] = useState(false),
    [chatBusy, setChatBusy] = useState(false),
    [qr, setQR] = useState(""),
    [undo, setUndo] = useState([]),
    [search, setSearch] = useState("");
  const file = useRef(),
    inFlight = useRef(false);
  const resolved = resolvedSheet(sheet),
    stats = metrics(resolved);
  useEffect(() => {
    api("/config")
      .then(setConfig)
      .catch((e) => setMessage(e.message));
    api("/auth/me")
      .then(async (d) => {
        setUser(d.user);
        const items = await api("/sheets");
        setList(items);
        if (items.length) setSheet(await api("/sheets/" + items[0].id));
        else setSheet(blankSheet("My first sheet"));
      })
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (config.apkURL)
      QRCode.toDataURL(config.apkURL, {
        width: 224,
        margin: 2,
        color: { dark: "#214f43", light: "#ffffff" },
      }).then(setQR);
  }, [config.apkURL]);
  useEffect(() => {
    const fn = (e) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", fn);
    return () => window.removeEventListener("beforeunload", fn);
  }, [dirty]);
  useEffect(() => {
    window.lazySheetsDictation = (text) => {
      setAssistant(true);
      setQuestion(text);
    };
    return () => {
      delete window.lazySheetsDictation;
    };
  }, []);
  const notify = (text) => setMessage(text);
  function edit(next) {
    setUndo((u) => [...u.slice(-19), sheet]);
    setSheet(next);
    setDirty(true);
  }
  async function save() {
    if (!user) {
      setModal("auth");
      return;
    }
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const saved = await api("/sheets" + (sheet.id ? "/" + sheet.id : ""), {
        method: sheet.id ? "PUT" : "POST",
        body: JSON.stringify(sheet),
      });
      setSheet(saved);
      setDirty(false);
      setList(await api("/sheets"));
      notify("Sheet saved to your account.");
    } catch (e) {
      notify(e.message);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  async function openSheet(id) {
    if (inFlight.current) return;
    if (
      dirty &&
      !confirm("Discard unsaved edits? Export or save first to keep them.")
    )
      return;
    try {
      setSheet(await api("/sheets/" + id));
      setDirty(false);
      setHistory([]);
      setUndo([]);
      setSidebar(false);
    } catch (e) {
      notify(e.message);
    }
  }
  function newSheet() {
    if (inFlight.current) return;
    if (dirty && !confirm("Discard unsaved edits and start a new sheet?"))
      return;
    setSheet(blankSheet());
    setDirty(true);
    setHistory([]);
    setUndo([]);
    setSidebar(false);
  }
  async function authenticate(e) {
    e.preventDefault();
    setBusy(true);
    const values = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const data = await api("/auth/" + authMode, {
        method: "POST",
        body: JSON.stringify(values),
      });
      setUser(data.user);
      const items = await api("/sheets");
      setList(items);
      if (!dirty) {
        if (items.length) setSheet(await api("/sheets/" + items[0].id));
        else setSheet(blankSheet("My first sheet"));
        setUndo([]);
      }
      setDirty(dirty);
      setHistory([]);
      setModal(null);
      notify("You are signed in.");
    } catch (e) {
      notify(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function exportSheet(format) {
    try {
      const name =
        sheet.name.replace(/[^\w\- ]/g, "").slice(0, 80) || "Lazy Sheets";
      if (format === "json")
        download(
          JSON.stringify(
            { format: "lazy-sheets", version: 1, ...sheet },
            null,
            2,
          ),
          "application/json",
          name + ".json",
        );
      if (format === "csv")
        download(safeCSV(resolved), "text/csv;charset=utf-8", name + ".csv");
      if (format === "pdf") {
        window.print();
      }
      if (format === "xlsx") {
        const { makeXLSX } = await import("./xlsx.js");
        download(
          makeXLSX(resolved),
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          name + ".xlsx",
        );
      }
      setModal(null);
    } catch (e) {
      notify("Export failed: " + e.message);
    }
  }
  async function importSheet(e) {
    if (inFlight.current) return;
    const f = e.target.files?.[0];
    if (!f) return;
    e.target.value = "";
    if (f.size > 2e6) {
      notify("Please choose a file under 2 MB.");
      return;
    }
    if (dirty && !confirm("Replace unsaved edits with this import?")) return;
    try {
      let data;
      if (f.name.toLowerCase().endsWith(".json")) {
        const raw = JSON.parse(await f.text());
        data = { name: raw.name, columns: raw.columns, rows: raw.rows };
      } else {
        const rows = parseCSV(await f.text());
        const head = rows.shift();
        data = {
          name: f.name.replace(/\.csv$/i, ""),
          columns: head.map((name) => ({
            name: name || "Column",
            role: "text",
            width: 200,
          })),
          rows: rows.length ? rows : [head.map(() => "")],
        };
        data.rows = data.rows.map((r) =>
          data.columns.map((_, i) => r[i] || ""),
        );
      }
      const { sheetSchema } = await import("../server/schema.js");
      const result = sheetSchema.safeParse(data);
      if (!result.success)
        throw Error(
          "Check dimensions: up to 1,000 rows, 26 columns and 5,000 characters per cell.",
        );
      edit(result.data);
      setHistory([]);
      notify(
        "Imported. Set column roles in Columns to calculate financial metrics, then save.",
      );
    } catch (err) {
      notify("Could not import: " + err.message);
    }
  }
  async function ask(e) {
    e?.preventDefault();
    if (!question.trim() || chatBusy) return;
    if (!user) {
      setModal("auth");
      return;
    }
    if (user.plan !== "plus") {
      setModal("plus");
      return;
    }
    if (!sheet.id || dirty) {
      notify(
        "Save your sheet before asking AI so it sees your latest figures.",
      );
      return;
    }
    setChatBusy(true);
    try {
      const data = await api("/sheets/" + sheet.id + "/chat", {
        method: "POST",
        body: JSON.stringify({ question, consent, history: history.slice(-6) }),
      });
      setHistory((h) => [
        ...h,
        { role: "user", content: question },
        { role: "assistant", content: data.answer },
      ]);
      setQuestion("");
    } catch (err) {
      notify(err.message);
    } finally {
      setChatBusy(false);
    }
  }
  function dictate() {
    const Recognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      notify(
        "Use your keyboard microphone, or the Talk button in the Android app.",
      );
      return;
    }
    const r = new Recognition();
    r.lang = "en-GB";
    r.onresult = (e) => setQuestion(e.results[0][0].transcript);
    r.onerror = () =>
      notify(
        "Dictation is unavailable. You can type or use your keyboard microphone.",
      );
    r.start();
  }
  function speak(text) {
    if (!window.speechSynthesis)
      return notify("Read aloud is unavailable in this browser.");
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-GB";
    speechSynthesis.speak(u);
  }
  return (
    <div className="app">
      <aside className={"sidebar " + (sidebar ? "shown" : "")}>
        <a className="brand" href="#" onClick={(e) => e.preventDefault()}>
          <span className="logo">
            <Grid2X2 size={24} />
          </span>
          lazy<span>sheets</span>
          <i />
        </a>
        <div className="workspace">
          <span className="avatar">
            {user ? user.email[0].toUpperCase() : "L"}
          </span>
          <div>
            <b>{user ? "My workspace" : "The little business"}</b>
            <small>{user ? "Personal workspace" : "Example workspace"}</small>
          </div>
          <ChevronDown size={16} />
        </div>
        <button className="new-sheet" onClick={newSheet}>
          <Plus size={18} />
          New sheet
        </button>
        <div className="nav-label">WORKSPACE</div>
        <button className="nav-item selected" onClick={() => setSidebar(false)}>
          <Grid2X2 size={18} />
          My sheets<span>{list.length || 1}</span>
        </button>
        <button className="nav-item" onClick={() => setModal("phone")}>
          <Smartphone size={18} />
          Get the Android app
        </button>
        <div className="sheet-list">
          <div className="nav-label">YOUR SHEETS</div>
          {list.length ? (
            list.map((s) => (
              <button
                key={s.id}
                className={s.id === sheet.id ? "current" : ""}
                onClick={() => openSheet(s.id)}
              >
                <span className="sheet-dot" />
                {s.name}
              </button>
            ))
          ) : (
            <button className="current">
              <span className="sheet-dot" />
              {sheet.name}
            </button>
          )}
        </div>
        <div className="sidebar-bottom">
          <div className="plus-card">
            <Sparkles size={21} />
            <b>A little less figuring out.</b>
            <p>Let AI help you understand the story behind your numbers.</p>
            <button onClick={() => setModal("plus")}>
              Explore Lazy Plus <span>✦</span>
            </button>
          </div>
          <button
            className="account"
            onClick={() => setModal(user ? "account" : "auth")}
          >
            <span className="avatar">
              {user ? user.email[0].toUpperCase() : "G"}
            </span>
            <div>
              <b>{user ? user.email : "Guest preview"}</b>
              <small>
                {user?.plan === "plus" ? "Lazy Plus" : "Free workspace"}
              </small>
            </div>
            <Settings2 size={18} />
          </button>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="icon mobile-menu"
              onClick={() => setSidebar(!sidebar)}
              aria-label="Toggle navigation"
            >
              <Menu size={20} />
            </button>
            <span>My sheets</span>
            <span>/</span>
            <b>{sheet.name}</b>
          </div>
          <div className="top-actions">
            <span className="saved">
              <span className={"status-dot " + (dirty ? "pending" : "")} />
              {dirty
                ? "Unsaved changes"
                : user && sheet.id
                  ? "Saved to account"
                  : "Sample data"}
            </span>
            <button className="quiet" onClick={() => setModal("phone")}>
              <Smartphone size={17} />
              <span>Take it with you</span>
            </button>
            <button className="save" onClick={save} disabled={busy}>
              <Save size={16} />
              {busy ? "Saving…" : "Save sheet"}
            </button>
          </div>
        </header>
        <main>
          <div className="page-heading">
            <div>
              <div className="eyebrow">A LITTLE SPACE. A LOT MORE CLARITY.</div>
              <input
                className="sheet-title"
                aria-label="Sheet name"
                value={sheet.name}
                maxLength={100}
                disabled={busy}
                onChange={(e) => edit({ ...sheet, name: e.target.value })}
              />
              <p>Your numbers, your notes. Room for all of it.</p>
            </div>
            <div className="heading-buttons">
              <button onClick={() => file.current.click()}>
                <Upload size={16} />
                Import
              </button>
              <button className="dark" onClick={() => setModal("export")}>
                <Download size={16} />
                Export sheet
                <ChevronDown size={14} />
              </button>
            </div>
          </div>
          {!user && (
            <div className="demo-banner">
              <Leaf size={16} />
              <span>
                You’re exploring a sample sheet. Make it yours when you’re
                ready.
              </span>
              <button onClick={() => setModal("auth")}>
                Create free account
              </button>
            </div>
          )}
          <div className="metrics">
            <article>
              <div>
                <span>Money in</span>
                <span className="metric-icon in">
                  <ArrowDownRight size={18} />
                </span>
              </div>
              <strong>{currency(stats.income)}</strong>
              <small>Recorded income · all rows</small>
            </article>
            <article>
              <div>
                <span>Money out</span>
                <span className="metric-icon out">
                  <ArrowUpRight size={18} />
                </span>
              </div>
              <strong>{currency(stats.expense)}</strong>
              <small>Recorded outgoings · all rows</small>
            </article>
            <article className="profit">
              <div>
                <span>What’s left</span>
                <span className="metric-icon">
                  <Leaf size={18} />
                </span>
              </div>
              <strong>{currency(stats.profit)}</strong>
              <small>
                Income minus outgoings{" "}
                <b>
                  {stats.margin === null ? "—" : stats.margin.toFixed(1) + "%"}{" "}
                  margin
                </b>
              </small>
            </article>
          </div>
          {stats.invalid.length > 0 && (
            <div className="error">
              Some amounts are invalid and excluded from totals:{" "}
              {stats.invalid.join(", ")}.
            </div>
          )}
          <div className={"work-area " + (!assistant ? "wide" : "")}>
            <section className="sheet-panel">
              <div className="sheet-toolbar">
                <div className="sheet-tab">
                  <Grid2X2 size={17} />
                  {sheet.name}
                </div>
                <div>
                  <button
                    className="icon"
                    aria-label="Undo last edit"
                    disabled={!undo.length || busy}
                    onClick={() => {
                      setSheet(undo.at(-1));
                      setUndo(undo.slice(0, -1));
                      setDirty(true);
                    }}
                  >
                    <Undo2 size={17} />
                  </button>
                  <button onClick={() => setModal("columns")} disabled={busy}>
                    <Settings2 size={15} />
                    Columns
                  </button>
                  <button
                    className="icon"
                    aria-label="Search sheet"
                    onClick={() => setSearch(search ? "" : " ")}
                  >
                    <Search size={17} />
                  </button>
                  {!assistant && (
                    <button onClick={() => setAssistant(true)}>
                      <Sparkles size={16} />
                      Assistant
                    </button>
                  )}
                </div>
              </div>
              <div className="formula-bar">
                <span>
                  {String.fromCharCode(65 + active[1])}
                  {active[0] + 1}
                </span>
                <i>fx</i>
                <span>
                  {sheet.rows[active[0]]?.[active[1]] ||
                    "Select a cell and start typing. Try =SUM(D1:D8)"}
                </span>
              </div>
              {search && (
                <input
                  className="search-field"
                  autoFocus
                  placeholder="Find text in this sheet…"
                  aria-label="Find text"
                  value={search.trimStart()}
                  onChange={(e) => setSearch(e.target.value || " ")}
                />
              )}
              <div className="grid-scroll">
                <table
                  className="grid"
                  style={{
                    width: 46 + sheet.columns.reduce((n, c) => n + c.width, 0),
                  }}
                >
                  <colgroup>
                    <col style={{ width: 46 }} />
                    {sheet.columns.map((c, i) => (
                      <col key={i} style={{ width: c.width }} />
                    ))}
                  </colgroup>
                  <thead>
                    <tr className="letters">
                      <th />
                      <>
                        {sheet.columns.map((c, i) => (
                          <th key={i}>{String.fromCharCode(65 + i)}</th>
                        ))}
                      </>
                    </tr>
                    <tr>
                      <th>#</th>
                      {sheet.columns.map((c, i) => (
                        <th key={i}>
                          <span>{c.name}</span>
                          {["income", "expense"].includes(c.role) && (
                            <small>GBP</small>
                          )}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {sheet.rows.map((row, r) => (
                      <tr
                        key={r}
                        className={
                          search.trim() &&
                          row.some((v) =>
                            v
                              .toLowerCase()
                              .includes(search.trim().toLowerCase()),
                          )
                            ? "match"
                            : ""
                        }
                      >
                        <th>{r + 1}</th>
                        {row.map((v, c) => (
                          <td
                            key={c}
                            className={
                              (sheet.columns[c].role === "income"
                                ? "income "
                                : sheet.columns[c].role === "expense"
                                  ? "expense "
                                  : "") +
                              (active[0] === r && active[1] === c
                                ? "active-cell"
                                : "")
                            }
                          >
                            <fieldset disabled={busy}>
                              <Cell
                                value={v}
                                display={evaluateCell(sheet, r, c)}
                                label={`${String.fromCharCode(65 + c)}${r + 1} ${sheet.columns[c].name}`}
                                onFocus={() => setActive([r, c])}
                                onChange={(value) =>
                                  edit({
                                    ...sheet,
                                    rows: sheet.rows.map((row, i) =>
                                      i === r
                                        ? row.map((x, j) =>
                                            j === c ? value : x,
                                          )
                                        : row,
                                    ),
                                  })
                                }
                              />
                            </fieldset>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="grid-bottom">
                <button
                  disabled={busy || sheet.rows.length >= 1000}
                  onClick={() =>
                    edit({
                      ...sheet,
                      rows: [...sheet.rows, sheet.columns.map(() => "")],
                    })
                  }
                >
                  <Plus size={16} />
                  Add row
                </button>
                <span>
                  {stats.records} records <span>·</span> {sheet.columns.length}{" "}
                  columns
                </span>
              </div>
              <div className="wrap-note">
                <span className="mini-icon">
                  <Check size={14} />
                </span>
                <b>Room to breathe.</b> Your rows grow automatically. Every word
                stays visible.<span className="auto-label">Auto-expand on</span>
              </div>
            </section>
            {assistant && (
              <aside className="assistant">
                <header>
                  <span className="sparkle-square">
                    <Sparkles size={19} />
                  </span>
                  <div>
                    <b>Your sheet, explained.</b>
                    <small>
                      Lazy assistant <span>PLUS</span>
                    </small>
                  </div>
                  <button
                    className="icon"
                    aria-label="Close assistant"
                    onClick={() => setAssistant(false)}
                  >
                    <PanelRightClose size={17} />
                  </button>
                </header>
                <div className="context">
                  <span className="status-dot" />
                  Context: this sheet · {stats.records} records
                </div>
                <div className="chat-content">
                  <div className="assistant-intro">
                    <span className="large-sparkle">✦</span>
                    <h3>
                      There’s a story in
                      <br />
                      your numbers.
                    </h3>
                    <p>Ask a question. Get a little clarity.</p>
                  </div>
                  <div className="insight">
                    <small>YOUR LIVE SNAPSHOT</small>
                    <p>
                      You’ve recorded <b>{currency(stats.income)}</b> in income
                      and <b>{currency(stats.expense)}</b> in outgoings.
                    </p>
                    <div>
                      <span>Cash-based surplus</span>
                      <b>{currency(stats.profit)}</b>
                    </div>
                    <small>Calculated from your sheet · not an AI answer</small>
                  </div>
                  {history.map((m, i) => (
                    <div key={i} className={"chat-bubble " + m.role}>
                      <small>
                        {m.role === "user" ? "You" : "Lazy assistant"}
                      </small>
                      <p>{m.content}</p>
                      {m.role === "assistant" && (
                        <button
                          className="icon"
                          aria-label="Read answer aloud"
                          onClick={() => speak(m.content)}
                        >
                          <Volume2 size={15} />
                        </button>
                      )}
                    </div>
                  ))}
                  {!history.length && (
                    <div className="suggestions">
                      <small>A FEW THINGS YOU COULD ASK</small>
                      {[
                        "How is my business doing?",
                        "Where is my money going?",
                        "What should I keep an eye on?",
                      ].map((q) => (
                        <button key={q} onClick={() => setQuestion(q)}>
                          <MessageCircle size={14} />
                          {q}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <form className="chat-form" onSubmit={ask}>
                  <label className="consent">
                    <input
                      type="checkbox"
                      checked={consent}
                      onChange={(e) => setConsent(e.target.checked)}
                    />
                    Allow this sheet’s context to be sent to OpenAI for answers.
                  </label>
                  <div className="composer">
                    <textarea
                      value={question}
                      onChange={(e) => setQuestion(e.target.value)}
                      maxLength={2000}
                      placeholder="Ask about your sheet…"
                      aria-label="Ask about your sheet"
                    />
                    <div>
                      <button
                        type="button"
                        className="icon"
                        aria-label="Dictate question"
                        onClick={dictate}
                      >
                        <Mic size={17} />
                      </button>
                      <span>
                        {chatBusy ? "Thinking…" : "A little help, on hand."}
                      </span>
                      <button
                        type="submit"
                        className="send"
                        aria-label="Send question"
                        disabled={chatBusy || !question.trim()}
                      >
                        <Send size={16} />
                      </button>
                    </div>
                  </div>
                  <small>
                    {user?.plan === "plus"
                      ? config.aiConfigured
                        ? "Answers may be imperfect. Check important figures."
                        : "AI connection pending. Live metrics work now."
                      : "AI conversations are an optional Lazy Plus feature."}
                  </small>
                </form>
              </aside>
            )}
          </div>
          <footer className="page-footer">
            <span>
              <Leaf size={14} />
              Less spreadsheet stress. More getting on with it.
            </span>
            <span>Made for the way you think.</span>
          </footer>
        </main>
      </div>
      {message && (
        <div className="toast" role="status">
          <span>{message}</span>
          <button
            className="icon"
            aria-label="Dismiss notification"
            onClick={() => setMessage("")}
          >
            <X size={17} />
          </button>
        </div>
      )}
      <input
        type="file"
        ref={file}
        hidden
        accept=".csv,.json"
        onChange={importSheet}
      />
      {modal === "auth" && (
        <Modal
          title={
            authMode === "register"
              ? "Make room for your ideas."
              : "Welcome back."
          }
          onClose={() => setModal(null)}
        >
          <p>Save your sheets and open them on another device.</p>
          <form className="auth-form" onSubmit={authenticate}>
            <label>
              Email
              <input type="email" name="email" autoComplete="email" required />
            </label>
            <label>
              Password
              <input
                type="password"
                name="password"
                minLength={12}
                maxLength={128}
                autoComplete={
                  authMode === "register" ? "new-password" : "current-password"
                }
                required
              />
            </label>
            <small>
              At least 12 characters. Password recovery is not yet available in
              this first version.
            </small>
            <button className="dark" disabled={busy}>
              {busy
                ? "One moment…"
                : authMode === "register"
                  ? "Create free account"
                  : "Sign in"}
            </button>
          </form>
          <button
            className="text-button"
            onClick={() =>
              setAuthMode(authMode === "register" ? "login" : "register")
            }
          >
            {authMode === "register"
              ? "Already have an account? Sign in"
              : "New here? Create an account"}
          </button>
        </Modal>
      )}
      {modal === "export" && (
        <Modal title="Take your sheet with you." onClose={() => setModal(null)}>
          <p>Choose a format that fits what’s next.</p>
          <div className="export-options">
            {[
              [
                "xlsx",
                "Excel workbook",
                "Wrapped text and readable row heights. Calculated values.",
              ],
              [
                "csv",
                "CSV file",
                "For other tools. Formula-like text is protected.",
              ],
              [
                "pdf",
                "PDF / Print",
                "Opens your browser’s print dialog. Choose Save as PDF.",
              ],
              [
                "json",
                "Lazy Sheets backup",
                "Preserves your layout, column roles and formulas.",
              ],
            ].map(([id, title, desc]) => (
              <button key={id} onClick={() => exportSheet(id)}>
                <span className="file-tag">{id.toUpperCase()}</span>
                <span>
                  <b>{title}</b>
                  <small>{desc}</small>
                </span>
                <Download size={18} />
              </button>
            ))}
          </div>
        </Modal>
      )}
      {modal === "columns" && (
        <Modal
          title="Give every column a purpose."
          onClose={() => setModal(null)}
        >
          <p>
            Income and outgoing roles power your totals. Width is in pixels.
          </p>
          <div className="column-settings">
            {sheet.columns.map((c, i) => (
              <div key={i}>
                <span>{String.fromCharCode(65 + i)}</span>
                <input
                  aria-label={`Column ${i + 1} name`}
                  value={c.name}
                  maxLength={80}
                  onChange={(e) =>
                    edit({
                      ...sheet,
                      columns: sheet.columns.map((x, j) =>
                        j === i ? { ...x, name: e.target.value } : x,
                      ),
                    })
                  }
                />
                <select
                  aria-label={`Column ${i + 1} role`}
                  value={c.role}
                  onChange={(e) =>
                    edit({
                      ...sheet,
                      columns: sheet.columns.map((x, j) =>
                        j === i ? { ...x, role: e.target.value } : x,
                      ),
                    })
                  }
                >
                  {roles.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <input
                  type="range"
                  min="100"
                  max="600"
                  step="20"
                  aria-label={`Column ${i + 1} width`}
                  value={c.width}
                  onChange={(e) =>
                    edit({
                      ...sheet,
                      columns: sheet.columns.map((x, j) =>
                        j === i ? { ...x, width: +e.target.value } : x,
                      ),
                    })
                  }
                />
                <button
                  className="icon"
                  aria-label={`Delete column ${i + 1}`}
                  disabled={sheet.columns.length === 1}
                  onClick={() => {
                    if (
                      confirm(
                        "Remove this column and its contents? You can undo this edit.",
                      )
                    )
                      edit({
                        ...sheet,
                        columns: sheet.columns.filter((_, j) => i !== j),
                        rows: sheet.rows.map((r) =>
                          r.filter((_, j) => i !== j),
                        ),
                      });
                  }}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
          <button
            className="dark"
            disabled={sheet.columns.length >= 26}
            onClick={() =>
              edit({
                ...sheet,
                columns: [
                  ...sheet.columns,
                  { name: "New column", role: "text", width: 200 },
                ],
                rows: sheet.rows.map((r) => [...r, ""]),
              })
            }
          >
            <Plus size={17} />
            Add column
          </button>
        </Modal>
      )}
      {modal === "phone" && (
        <Modal
          title="Your sheets. Wherever you are."
          onClose={() => setModal(null)}
        >
          <div className="phone-preview">
            <Smartphone size={44} />
            <h3>Lazy Sheets for Android</h3>
            <p>
              Open the same account, see your latest saved sheets, and talk
              through your numbers with Lazy Plus.
            </p>
            {qr ? (
              <>
                <img
                  src={qr}
                  width="224"
                  height="224"
                  alt="Scan to download the Android APK"
                />
                <a className="button dark" href={config.apkURL}>
                  Download Android APK
                </a>
                <small>
                  Sign in on your phone. The QR contains only the download link,
                  never your account credentials.
                </small>
              </>
            ) : (
              <div className="notice">
                The Android project is included. Your download QR will appear
                here once a signed APK release URL is configured.
              </div>
            )}
          </div>
        </Modal>
      )}
      {modal === "plus" && (
        <Modal
          title="A little help from Lazy Plus."
          onClose={() => setModal(null)}
        >
          <p>
            Keep spreadsheets free. Add an AI assistant when you need more
            insight.
          </p>
          <ul className="feature-list">
            <li>Ask about income, outgoings and cash-based profit</li>
            <li>Understand spending categories and performance</li>
            <li>Continue conversations on your Android phone</li>
            <li>Daily usage caps to keep costs predictable</li>
          </ul>
          {config.upgradeURL ? (
            <a
              className="button dark"
              href={config.upgradeURL}
              target="_blank"
              rel="noopener noreferrer"
            >
              Visit the upgrade website
            </a>
          ) : (
            <div className="notice">
              Paid upgrades aren’t open yet. Pricing and the payment website
              will be added later. No payment is taken here.
            </div>
          )}
          <p className="muted">
            AI needs a configured provider and an account enabled by the
            operator. Free accounts always retain their sheets and exports.
          </p>
        </Modal>
      )}
      {modal === "account" && (
        <Modal title="Your workspace" onClose={() => setModal(null)}>
          <p>{user.email}</p>
          <p>
            Plan: <b>{user.plan === "plus" ? "Lazy Plus" : "Free"}</b>
          </p>
          <button onClick={() => setModal("phone")}>
            <Smartphone size={18} />
            Android download & QR
          </button>
          <button
            className="text-button"
            onClick={async () => {
              if (dirty && !confirm("Sign out and discard unsaved changes?"))
                return;
              try {
                await api("/auth/logout", { method: "POST" });
                setUser(null);
                csrf = "";
                setSheet(sampleSheet());
                setList([]);
                setDirty(false);
                setUndo([]);
                setHistory([]);
                setModal(null);
              } catch (e) {
                notify(e.message);
              }
            }}
          >
            <LogOut size={16} />
            Sign out
          </button>
        </Modal>
      )}
    </div>
  );
}
