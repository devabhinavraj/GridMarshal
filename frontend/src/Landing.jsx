import { useMemo, useState } from "react";
import Chart from "./Chart.jsx";

// Exact household baseline points and tariff bands from backend/app/scheduler.py
const PTS = [[18,150],[19,160],[20,165],[21,150],[22,130],[23,110],[24,95],[26,85],[28,80],[30,95],[31,112]];
const RATE = { peak: 9.5, std: 7.0, off: 5.5 };

function interpBase(h) {
  for (let i = 0; i < PTS.length - 1; i++) {
    const [a, x] = PTS[i], [b, y] = PTS[i + 1];
    if (h >= a && h <= b) return x + ((y - x) * (h - a)) / (b - a);
  }
  return PTS[PTS.length - 1][1];
}

function getBand(h) {
  const d = h % 24;
  return d >= 18 && d < 22 ? "peak" : d >= 23 || d < 6 ? "off" : "std";
}

function slotLabel(h) {
  const d = h % 24;
  const hh = Math.floor(d);
  const mm = Math.round((d % 1) * 60);
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

function buildBaselinePreview() {
  const limit = 250;
  const slots = Array.from({ length: 52 }, (_, i) => {
    const h = 18 + i * 0.25;
    const base = interpBase(h);
    // Illustrative uncoordinated evening surge (18:30-22:30) vs valley-filled 92% cap (230 kVA)
    const uncEv = i >= 2 && i <= 18 ? Math.sin(((i - 2) / 16) * Math.PI) * 145 : i > 18 && i <= 26 ? Math.max(0, (26 - i) * 6) : 0;
    const coordEv = i >= 14 && i <= 47 ? Math.min(230 - base, 118) : i >= 4 && i < 14 ? 32 : 12;
    const band = getBand(h);
    return {
      t: slotLabel(h),
      base: Math.round(base * 10) / 10,
      unc: Math.round((base + uncEv) * 10) / 10,
      coord: Math.round(Math.min(230, base + coordEv) * 10) / 10,
      band,
      rate: RATE[band],
    };
  });
  return { limit, slots };
}

const FEATURES = [
  {
    tag: "scheduler.py",
    title: "Least-Laxity-First Priority",
    desc: "Computes slack = (departure − arrival) − (kWh needed / charger kW) for every EV. Vehicles with the tightest departure window charge first, tagged urgent (<2h), normal (2–5h), or relaxed.",
  },
  {
    tag: "ToU + Valley Fill",
    title: "Tariff-Aware Slot Scoring",
    desc: "Ranks each 15-minute interval by (household base + EV load) + 4 × tariff rate, shifting flexible charging out of ₹9.5/kWh peak hours into ₹5.5/kWh overnight off-peak troughs.",
  },
  {
    tag: "92% Cap",
    title: "Hard Transformer Guardrail",
    desc: "Enforces an 8% safety headroom ceiling (0.92 × transformer kVA) across all 52 overnight slots so substation relays never trip, even when dozens of cars plug in together.",
  },
  {
    tag: "Live Telemetry",
    title: "Load Dial & 15-Min Scrubber",
    desc: "Scrub across 18:00 to 07:00 to inspect exact kVA load, active charging count, household vs. EV split, and dial states (safe, warn >90%, overload >100%).",
  },
  {
    tag: "SVG Charts",
    title: "Before & After Load Curves",
    desc: "Compare uncoordinated plug-in surges—with overload zones highlighted in crimson—against GridMarshal's flattened valley-filled curve with spare headroom readout.",
  },
  {
    tag: "FastAPI + SQLite",
    title: "Fleet Queue & 40-Car Demo",
    desc: "Add custom EVs (3.3, 7.4, or 11 kW chargers), remove vehicles, adjust transformer kVA (150–500 kVA in UI), inspect 52-slot per-car charging strips, or seed 40 demo cars.",
  },
];

export default function Landing({ liveState, apiStatus, onStartDashboard, seeding }) {
  const [previewMode, setPreviewMode] = useState("coord");
  const [hoverBand, setHoverBand] = useState(null);

  const fallback = useMemo(() => buildBaselinePreview(), []);
  const hasLiveCars = Boolean(liveState && liveState.vehicles && liveState.vehicles.length > 0);
  const chartData = hasLiveCars ? liveState : fallback;
  const ymax = Math.ceil(Math.max(...chartData.slots.map(x => x.unc), chartData.limit) / 100) * 100 + 50;

  return (
    <div className="lp">
      {/* Top Navigation */}
      <header className="lp-nav">
        <div className="lp-nav-in">
          <a href="#top" className="lp-brand">
            <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
              <rect x="1" y="1" width="24" height="24" rx="2" fill="#1B2C3C" stroke="#38B2A6" strokeWidth="1.5" />
              <path d="M5 17h4l3-8 3 10 2.5-6H21" fill="none" stroke="#38B2A6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <div>
              <b>GridMarshal</b>
              <span>EV Charging Load Coordinator</span>
            </div>
          </a>

          <nav className="lp-links" aria-label="Landing sections">
            <a href="#features">Features</a>
            <a href="#tariffs">Tariff &amp; Load</a>
          </nav>

          <div className="lp-nav-actions">
            <span className={"lp-status " + (apiStatus === "online" ? "online" : "offline")}>
              <i />
              {apiStatus === "online"
                ? `API Online · ${liveState?.limit ?? 250} kVA`
                : apiStatus === "checking"
                ? "Checking API…"
                : "API Port 8000"}
            </span>
            <button type="button" className="btn-primary lp-nav-cta" onClick={() => onStartDashboard(false)}>
              Get Started →
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section id="top" className="lp-hero">
        <div className="lp-wrap lp-hero-grid">
          <div className="lp-hero-copy">
            <div className="lp-eyebrow">Block C Substation · Bhubaneswar · 15-Min Slot Coordination</div>
            <h1>Coordinate overnight EV charging before the transformer trips.</h1>
            <p className="lp-lead">
              When residents plug in together at 18:30, neighborhood transformers overload. GridMarshal schedules every EV across{" "}
              <b>52 fifteen-minute slots (18:00–07:00)</b> using least-laxity priority and Time-of-Use valley filling—holding total load inside{" "}
              <b>92% of transformer kVA</b>.
            </p>

            <div className="lp-cta-row">
              <button type="button" className="btn-primary btn-lg" disabled={seeding} onClick={() => onStartDashboard(false)}>
                Get Started →
              </button>
              <button type="button" className="btn-ghost-dark btn-lg" disabled={seeding} onClick={() => onStartDashboard(true)}>
                {seeding ? "Loading 40-Car Demo…" : "Load 40-Car Demo & Start"}
              </button>
            </div>

            <div className="lp-hero-specs">
              <div>
                <b>52 slots</b>
                <span>15-min intervals · 18:00–07:00</span>
              </div>
              <div>
                <b>92% ceiling</b>
                <span>8% transformer safety headroom</span>
              </div>
              <div>
                <b>₹5.5–₹9.5</b>
                <span>Peak, Standard &amp; Off-peak INR/kWh</span>
              </div>
            </div>
          </div>

          {/* Interactive Substation Preview */}
          <div className="lp-preview">
            <div className="lp-preview-head">
              <div>
                <span className="lp-preview-tag">
                  {hasLiveCars ? `Live API · ${liveState.metrics.cars} EVs` : "Simulation Preview · 250 kVA"}
                </span>
                <strong>
                  {previewMode === "coord"
                    ? "Coordinated by GridMarshal (92% Cap)"
                    : "Uncoordinated (Everyone Plugs In)"}
                </strong>
              </div>
              <div className="lp-toggle" role="group" aria-label="Load curve preview mode">
                <button
                  type="button"
                  className={previewMode === "unc" ? "active bad" : ""}
                  onClick={() => setPreviewMode("unc")}
                >
                  Uncoordinated
                </button>
                <button
                  type="button"
                  className={previewMode === "coord" ? "active good" : ""}
                  onClick={() => setPreviewMode("coord")}
                >
                  Coordinated
                </button>
              </div>
            </div>

            <div className="lp-preview-chart">
              <Chart slots={chartData.slots} k={previewMode} limit={chartData.limit} ymax={ymax} scrub={8} />
            </div>

            <div className="lp-preview-foot">
              {hasLiveCars ? (
                <>
                  <div>
                    <span>Peak Reduction</span>
                    <b>{liveState.metrics.reduction}%</b>
                  </div>
                  <div>
                    <span>Relay Trips Avoided</span>
                    <b>{liveState.metrics.trips_unc - liveState.metrics.trips_coord}</b>
                  </div>
                  <div>
                    <span>On-Time Departure</span>
                    <b>{liveState.metrics.on_time}%</b>
                  </div>
                  <div>
                    <span>Tariff Saved</span>
                    <b>₹{(liveState.metrics.cost_unc - liveState.metrics.cost_coord).toLocaleString("en-IN")}</b>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <span>Time Window</span>
                    <b>18:00 → 07:00</b>
                  </div>
                  <div>
                    <span>Safety Cap</span>
                    <b>230 kVA (92%)</b>
                  </div>
                  <div>
                    <span>Chargers</span>
                    <b>3.3 / 7.4 / 11 kW</b>
                  </div>
                  <div>
                    <span>Priority Rule</span>
                    <b>Least Slack</b>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Strip */}
      <section id="features" className="lp-section">
        <div className="lp-wrap">
          <div className="lp-sec-head">
            <span className="lp-kicker">Complete Project Overview</span>
            <h2>Every capability built into GridMarshal</h2>
            <p>
              From priority-ranked EV scheduling and transformer protection to live 15-minute load inspection and fleet management.
            </p>
          </div>

          <div className="lp-feat-grid">
            {FEATURES.map(feat => (
              <article key={feat.title} className="lp-feat-card">
                <span className="lp-feat-tag">{feat.tag}</span>
                <h3>{feat.title}</h3>
                <p>{feat.desc}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ToU Tariffs & Baseline Load */}
      <section id="tariffs" className="lp-section lp-section-alt">
        <div className="lp-wrap">
          <div className="lp-sec-head">
            <span className="lp-kicker">Overnight Grid Profile</span>
            <h2>Time-of-Use tariff bands &amp; household baseline</h2>
            <p>
              Household demand peaks around 20:00 at 165 kVA and drops to 80 kVA at 04:00. GridMarshal aligns EV charging with off-peak rates and spare substation capacity.
            </p>
          </div>

          <div className="lp-tariff-grid">
            <div
              className={"lp-tariff-card peak" + (hoverBand === "peak" ? " active" : "")}
              onMouseEnter={() => setHoverBand("peak")}
              onMouseLeave={() => setHoverBand(null)}
            >
              <div className="lp-tariff-top">
                <span className="lp-band-pill peak">Peak Hours</span>
                <strong>₹9.5 / kWh</strong>
              </div>
              <div className="lp-tariff-time">18:00 – 22:00 (16 slots)</div>
              <p>Highest household baseline (150–165 kVA). Only urgent, low-slack EVs draw power here while respecting the 92% cap.</p>
            </div>

            <div
              className={"lp-tariff-card std" + (hoverBand === "std" ? " active" : "")}
              onMouseEnter={() => setHoverBand("std")}
              onMouseLeave={() => setHoverBand(null)}
            >
              <div className="lp-tariff-top">
                <span className="lp-band-pill std">Standard Hours</span>
                <strong>₹7.0 / kWh</strong>
              </div>
              <div className="lp-tariff-time">22:00 – 23:00 &amp; 06:00 – 07:00 (8 slots)</div>
              <p>Shoulder transition periods as evening household demand ramps down or early morning departures finish topping off.</p>
            </div>

            <div
              className={"lp-tariff-card off" + (hoverBand === "off" ? " active" : "")}
              onMouseEnter={() => setHoverBand("off")}
              onMouseLeave={() => setHoverBand(null)}
            >
              <div className="lp-tariff-top">
                <span className="lp-band-pill off">Off-Peak Hours</span>
                <strong>₹5.5 / kWh</strong>
              </div>
              <div className="lp-tariff-time">23:00 – 06:00 (28 slots)</div>
              <p>Lowest household load (80–110 kVA) and lowest energy cost. GridMarshal valley-fills flexible EV sessions here overnight.</p>
            </div>
          </div>

          <div className="lp-timeline-box">
            <div className="lp-timeline-head">
              <b>52-Slot Overnight Schedule Strip (18:00 → 07:00)</b>
              <span>Hover tariff cards above to highlight matching slots</span>
            </div>
            <div className="lp-slot-bar" aria-label="52 overnight tariff slots">
              {fallback.slots.map((s, i) => (
                <div
                  key={i}
                  className={
                    "lp-slot " +
                    s.band +
                    (hoverBand && hoverBand !== s.band ? " dimmed" : "")
                  }
                  title={`${s.t} · Base ${s.base} kVA · ₹${s.rate}/kWh`}
                />
              ))}
            </div>
            <div className="lp-slot-axis">
              <span>18:00</span>
              <span>20:00 (165 kVA base)</span>
              <span>22:00</span>
              <span>00:00</span>
              <span>02:00</span>
              <span>04:00 (80 kVA base)</span>
              <span>06:00</span>
              <span>07:00</span>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom Get Started Banner */}
      <section className="lp-cta-band">
        <div className="lp-wrap lp-cta-inner">
          <div>
            <h2>Ready to coordinate Block C substation?</h2>
            <p>
              Open the interactive dashboard to adjust transformer capacity, inspect the 15-minute load dial, add EVs, or simulate 40 parked vehicles.
            </p>
          </div>
          <div className="lp-cta-row">
            <button type="button" className="btn-primary btn-lg" disabled={seeding} onClick={() => onStartDashboard(false)}>
              Get Started →
            </button>
            <button type="button" className="btn-ghost-dark btn-lg" disabled={seeding} onClick={() => onStartDashboard(true)}>
              {seeding ? "Seeding 40 Cars…" : "Start with 40-Car Demo"}
            </button>
          </div>
        </div>
      </section>

      <footer className="lp-footer">
        <div className="lp-wrap lp-footer-in">
          <span><b>GridMarshal</b> · Residential EV Charging Load Coordinator</span>
          <span>52-Slot Least-Laxity &amp; ToU Valley-Fill Prototype</span>
        </div>
      </footer>
    </div>
  );
}
