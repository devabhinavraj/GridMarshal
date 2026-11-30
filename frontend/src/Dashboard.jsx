import { useEffect, useState, useCallback } from "react";
import Chart from "./Chart.jsx";

export const api = async (p, o) => {
  const res = await fetch("/api" + p, {
    headers: { "Content-Type": "application/json" },
    ...o,
  });
  if (!res.ok) {
    let msg = `API error (${res.status})`;
    try {
      const err = await res.json();
      if (err?.detail) msg = typeof err.detail === "string" ? err.detail : JSON.stringify(err.detail);
    } catch {
      // ignore parse errors
    }
    throw new Error(msg);
  }
  return res.json();
};

const toH = t => {
  const [h, m] = t.split(":").map(Number);
  return h + m / 60;
};

function Dial({ value, limit }) {
  const pct = Math.min(value / limit, 1.25), a = Math.PI * (1 - pct / 1.25), r = 78, cx = 100, cy = 98;
  const p = (ang, rad) => [cx + rad * Math.cos(ang), cy - rad * Math.sin(ang)];
  const lim = Math.PI * (1 - 1 / 1.25), [nx, ny] = p(a, 66), [l1x, l1y] = p(lim, r - 10), [l2x, l2y] = p(lim, r + 8);
  const hot = value > limit, warn = value > limit * 0.9;
  return (
    <svg viewBox="0 0 200 118" className="dial">
      <path d={`M${p(Math.PI, r)}A${r},${r} 0 0 1 ${p(0, r)}`} className="track" />
      <path d={`M${p(Math.PI, r)}A${r},${r} 0 0 1 ${p(a, r)}`} className={"fill " + (hot ? "hot" : warn ? "warn" : "ok")} />
      <line x1={l1x} y1={l1y} x2={l2x} y2={l2y} className="limit" />
      <line x1={cx} y1={cy} x2={nx} y2={ny} className="needle" />
      <circle cx={cx} cy={cy} r="5" className="hub" />
    </svg>
  );
}

export default function Dashboard({ initialData, startWithDemo, onDemoConsumed, onBackToLanding }) {
  const [d, setD] = useState(initialData ?? null);
  const [t, setT] = useState(8);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [f, setF] = useState({
    owner: "",
    battery: 25,
    target: 80,
    capacity: 30,
    max_kw: 7.4,
    arrive: "18:30",
    depart: "07:00",
  });

  const load = useCallback(() => {
    setErr("");
    setD(null);
    const req = startWithDemo ? api("/seed", { method: "POST" }) : api("/state");
    req
      .then(res => {
        setD(res);
        if (startWithDemo && onDemoConsumed) onDemoConsumed();
      })
      .catch(() => setD(false));
  }, [startWithDemo, onDemoConsumed]);

  useEffect(() => {
    if (startWithDemo || initialData == null) {
      load();
    }
  }, [load, startWithDemo, initialData]);

  const run = async fn => {
    setBusy(true);
    setErr("");
    try {
      const r = await fn();
      setD(r);
      return r;
    } catch (e) {
      setErr(e.message || "Request failed. Check backend API.");
      return null;
    } finally {
      setBusy(false);
    }
  };

  const saveLimit = v => run(() => api("/config", { method: "PUT", body: JSON.stringify({ transformer_kva: +v }) }));

  if (d === false) {
    return (
      <div className="boot-wrap">
        <div className="boot-card">
          <div className="boot-badge">API Offline · Port 8000</div>
          <h1>Backend not reachable</h1>
          <p>
            GridMarshal needs the FastAPI scheduler running on port <code>8000</code> to simulate transformer slots and persist your EV queue.
          </p>
          <pre className="boot-cmd">
            cd backend{"\n"}
            .venv\Scripts\activate{"\n"}
            pip install -r requirements.txt{"\n"}
            python -m uvicorn app.main:app --reload --port 8000
          </pre>
          <div className="boot-actions">
            <button className="btn-primary" onClick={load}>Retry connection</button>
            <button className="btn-secondary" onClick={onBackToLanding}>← Back to overview</button>
          </div>
        </div>
      </div>
    );
  }

  if (!d) return <div className="boot">Reading transformer…</div>;

  const m = d.metrics, s = d.slots[t], ymax = Math.ceil(Math.max(...d.slots.map(x => x.unc), d.limit) / 100) * 100 + 50;
  const active = d.vehicles.filter(v => v.plan[t] > 0), evNow = s.coord - s.base;

  const submit = e => {
    e.preventDefault();
    if (!f.owner.trim()) return;
    run(() =>
      api("/vehicles", {
        method: "POST",
        body: JSON.stringify({
          ...f,
          bay: "B-" + String(m.cars + 1).padStart(2, "0"),
          battery: +f.battery,
          target: +f.target,
          capacity: +f.capacity,
          max_kw: +f.max_kw,
          arrive: toH(f.arrive),
          depart: toH(f.depart),
        }),
      })
    ).then(res => {
      if (res) setF({ ...f, owner: "" });
    });
  };

  const set = k => e => setF({ ...f, [k]: e.target.value });

  return (
    <div className="shell">
      <aside className="rail">
        <div className="rail-top">
          <button type="button" className="back-link" onClick={onBackToLanding}>
            ← Project overview
          </button>
          <div className="mark">
            <b>GridMarshal</b>
            <span>Block C substation · Bhubaneswar</span>
          </div>
        </div>

        <div className="dialbox">
          <Dial value={s.coord} limit={d.limit} />
          <div className="read">
            <strong>{Math.round(s.coord)}</strong>
            <span>of {d.limit} kVA at {s.t}</span>
          </div>
          <div className={"state " + s.band}>
            {s.band === "peak" ? "Peak hours · ₹9.5/kWh" : s.band === "off" ? "Off-peak · ₹5.5/kWh" : "Standard · ₹7/kWh"}
          </div>
        </div>

        <label className="ctl">
          Time of evening: {s.t}
          <input type="range" min="0" max="51" value={t} onChange={e => setT(+e.target.value)} />
        </label>

        <dl className="split">
          <div><dt>Household</dt><dd>{Math.round(s.base)}</dd></div>
          <div><dt>EV load</dt><dd>{Math.round(evNow)}</dd></div>
          <div><dt>Charging</dt><dd>{active.length}</dd></div>
        </dl>

        <label className="ctl">
          Transformer capacity: {d.limit} kVA
          <input
            type="range"
            min="150"
            max="500"
            step="10"
            value={d.limit}
            onChange={e => setD({ ...d, limit: +e.target.value })}
            onMouseUp={e => saveLimit(e.target.value)}
            onTouchEnd={e => saveLimit(e.target.value)}
            onKeyUp={e => saveLimit(e.target.value)}
          />
        </label>

        <div className="legend">
          <span><i className="sw peak" />Peak 18–22</span>
          <span><i className="sw std" />Standard</span>
          <span><i className="sw off" />Off-peak 23–06</span>
        </div>

        <button className="ghost" disabled={busy} onClick={() => run(() => api("/seed", { method: "POST" }))}>
          Load 40-car demo
        </button>
      </aside>

      <main>
        <header className="hero">
          <h1>{m.trips_unc ? `${m.trips_unc} blackout${m.trips_unc > 1 ? "s" : ""} avoided tonight` : "Load stays inside the limit"}</h1>
          <p>
            Uncoordinated, the evening peak reaches <b>{m.peak_unc} kVA</b> on a {d.limit} kVA transformer. Staggered, it never goes above{" "}
            <b>{m.peak_coord} kVA</b>.
          </p>
          <div className="kpis">
            <div><b>{m.reduction}%</b>peak reduction</div>
            <div><b>{m.trips_coord}</b>relay trips <small>(was {m.trips_unc})</small></div>
            <div><b>{m.on_time}%</b>charged by departure</div>
            <div><b>₹{(m.cost_unc - m.cost_coord).toLocaleString("en-IN")}</b>saved on tariff</div>
          </div>
        </header>

        {err && <div className="dash-err" role="alert">{err}</div>}

        <section className="pair">
          <figure className="bad">
            <figcaption>
              <b>Everyone plugs in</b>
              <span>peak {m.peak_unc} kVA · {m.trips_unc} trip{m.trips_unc !== 1 && "s"}</span>
            </figcaption>
            <Chart slots={d.slots} k="unc" limit={d.limit} ymax={ymax} scrub={t} />
          </figure>
          <figure className="good">
            <figcaption>
              <b>Coordinated by GridMarshal</b>
              <span>peak {m.peak_coord} kVA · {m.headroom} kVA spare</span>
            </figcaption>
            <Chart slots={d.slots} k="coord" limit={d.limit} ymax={ymax} scrub={t} />
          </figure>
        </section>

        <section className="queue">
          <div className="qhead">
            <h2>Charging queue</h2>
            <p>Least slack goes first. Each strip shows when that car draws power, 18:00 to 07:00.</p>
          </div>
          <form className="add" onSubmit={submit}>
            <input placeholder="Owner name" aria-label="Owner name" value={f.owner} onChange={set("owner")} />
            <label>Battery now %<input type="number" min="0" max="100" value={f.battery} onChange={set("battery")} /></label>
            <label>Needed %<input type="number" min="1" max="100" value={f.target} onChange={set("target")} /></label>
            <label>Pack kWh<input type="number" min="1" max="120" value={f.capacity} onChange={set("capacity")} /></label>
            <label>
              Charger
              <select value={f.max_kw} onChange={set("max_kw")}>
                <option value="3.3">3.3 kW</option>
                <option value="7.4">7.4 kW</option>
                <option value="11">11 kW</option>
              </select>
            </label>
            <label>Plugs in<input type="time" value={f.arrive} onChange={set("arrive")} /></label>
            <label>Leaves<input type="time" value={f.depart} onChange={set("depart")} /></label>
            <button disabled={busy}>Add vehicle</button>
          </form>

          {m.cars === 0 ? (
            <div className="empty-box">
              <p className="empty">No vehicles yet. Add one above or load the 40-car apartment demo to see the schedule.</p>
              <button className="btn-primary" disabled={busy} onClick={() => run(() => api("/seed", { method: "POST" }))}>
                Load 40-car demo
              </button>
            </div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Priority</th>
                  <th>Vehicle</th>
                  <th>Charge</th>
                  <th>Leaves</th>
                  <th>Charging window</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {d.vehicles.map(v => (
                  <tr key={v.id}>
                    <td>
                      <span className={"pri " + v.level}>#{v.rank}</span>{" "}
                      <small>{v.level === "high" ? "urgent" : v.level === "med" ? "normal" : "relaxed"}</small>
                    </td>
                    <td><b>{v.owner}</b><small>{v.bay} · {v.max_kw} kW</small></td>
                    <td>
                      <div className="bat"><i style={{ width: v.battery + "%" }} /><u style={{ left: v.target + "%" }} /></div>
                      <small>{v.battery}% → {v.target}%</small>
                    </td>
                    <td>{v.depart}</td>
                    <td>
                      <div className="strip">
                        {v.plan.map((kw, i) => (
                          <i
                            key={i}
                            className={(kw ? "on " : "") + d.slots[i].band + (i === t ? " now" : "")}
                            style={kw ? { opacity: 0.45 + (0.55 * kw) / v.max_kw } : null}
                            title={`${d.slots[i].t} · ${kw} kW`}
                          />
                        ))}
                      </div>
                    </td>
                    <td>
                      <span className={v.ok ? "ok" : "late"}>{v.ok ? "On time" : "Short"}</span>{" "}
                      <button
                        className="x"
                        aria-label="Remove vehicle"
                        onClick={() => run(() => api("/vehicles/" + v.id, { method: "DELETE" }))}
                      >
                        ×
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </main>
    </div>
  );
}
