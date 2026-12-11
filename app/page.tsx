"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase, STATION_ID } from "@/lib/supabase";

type Tank = {
  dist_cm: number | null;
  level_cm: number | null;
  pct: number | null;
  vol_l: number | null;
  valid: boolean;
};

type Telemetry = {
  time: string;
  uptime_s: number;
  mode: string;
  strategy: string;
  fault: string;
  estop: boolean;
  dry: boolean;
  sensor_fault: boolean;
  upper: Tank;
  lower: Tank;
  q_in_lpm: number | null;
  q_out_lpm: number | null;
  v_in_l: number;
  v_out_l: number;
  dvdt_lpm: number | null;
  bal_err_lpm: number | null;
  cum_bal_err_l: number;
  p1: boolean;
  p2: boolean;
  v1: boolean;
  v2: boolean;
  v3: boolean;
  p1_run_s: number;
  p2_run_s: number;
  energy_kwh_est: number;
  sp_low: number;
  sp_high: number;
  rssi: number;
};

type Point = {
  t: number;
  up: number | null;
  lo: number | null;
  qin: number | null;
  qout: number | null;
};

const STALE_AFTER_MS = 10_000;
const MAX_POINTS = 180;
const EMPTY_TANK: Tank = { dist_cm: null, level_cm: null, pct: null, vol_l: null, valid: false };

const fmt = (x: number | null | undefined, d = 1) =>
  x === null || x === undefined || Number.isNaN(x) ? "--" : x.toFixed(d);

const hms = (s: number) => {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h}h ${String(m).padStart(2, "0")}m`;
};

const CSS = `
*{box-sizing:border-box}
body{margin:0}
.app{min-height:100vh;padding:24px;background:radial-gradient(circle at top,#1e293b,#0b1120 60%);color:#e2e8f0;font-family:system-ui,-apple-system,sans-serif}
.wrap{max-width:1200px;margin:0 auto;display:grid;gap:16px}
.login-wrap{min-height:80vh;display:grid;place-items:center}
.login{width:min(360px,100%);display:grid;gap:10px;background:rgba(30,41,59,.75);padding:24px;border-radius:16px;border:1px solid rgba(148,163,184,.15)}
.card{background:rgba(30,41,59,.75);border:1px solid rgba(148,163,184,.15);border-radius:16px;padding:16px;box-shadow:0 8px 24px rgba(0,0,0,.25)}
.ct{font-weight:600;margin-bottom:10px;color:#cbd5e1;letter-spacing:.02em}
.grid4{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}
.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px}
.stat{background:rgba(15,23,42,.6);border-radius:12px;padding:12px}
.sl{font-size:12px;color:#94a3b8;text-transform:uppercase;letter-spacing:.06em}
.sv{font-size:22px;font-weight:700;margin-top:4px}
.sv small{font-size:13px;color:#94a3b8;font-weight:500}
.sv.good{color:#4ade80}.sv.bad{color:#f87171}.sv.warn{color:#fbbf24}
.top{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px}
h1{margin:0;font-size:24px}
.sid{font-size:13px;color:#7dd3fc;font-weight:500;margin-left:8px}
.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.badge{padding:6px 12px;border-radius:999px;font-size:12px;font-weight:700;letter-spacing:.05em}
.badge.good{background:rgba(74,222,128,.15);color:#4ade80;box-shadow:0 0 12px rgba(74,222,128,.3)}
.badge.bad{background:rgba(248,113,113,.15);color:#f87171}
.alarm{background:rgba(248,113,113,.15);border:1px solid #f87171;color:#fecaca;padding:12px 16px;border-radius:12px;font-weight:600}
.tankRow{display:flex;gap:16px;align-items:stretch}
.tankOuter{position:relative;width:110px;height:220px;border:2px solid #334155;border-radius:14px;overflow:hidden;background:#0f172a;flex:none}
.tankFill{position:absolute;left:0;right:0;bottom:0;transition:height .6s ease,background .3s}
.tankMark{position:absolute;left:0;right:0;border-top:2px dashed #facc15;opacity:.8}
.tankPct{position:absolute;inset:0;display:grid;place-items:center;font-weight:800;font-size:18px;text-shadow:0 1px 4px #000}
.tankStats{flex:1;display:grid;gap:10px;align-content:start}
.chart{width:100%;height:auto}
.grid{stroke:rgba(148,163,184,.15)}
.ax{fill:#64748b;font-size:11px}
.legend{display:flex;gap:14px;font-size:13px;color:#94a3b8;margin-top:6px;align-items:center;flex-wrap:wrap}
.legend i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px}
.legend em{margin-left:auto;font-style:normal}
.pills{display:flex;gap:10px;flex-wrap:wrap}
.pill{display:flex;align-items:center;gap:8px;padding:8px 14px;border-radius:999px;background:#0f172a;border:1px solid #334155;font-size:14px}
.pill i{width:8px;height:8px;border-radius:50%;background:#475569}
.pill.on{border-color:#4ade80;color:#bbf7d0}
.pill.on i{background:#4ade80;box-shadow:0 0 8px #4ade80}
.btns{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px}
button{padding:9px 14px;border:0;border-radius:10px;background:linear-gradient(135deg,#3b82f6,#06b6d4);color:#fff;font-weight:600;cursor:pointer}
button:disabled{opacity:.6;cursor:default}
button.ghost{background:transparent;border:1px solid #475569;color:#cbd5e1}
input{padding:10px 12px;border-radius:10px;border:1px solid #334155;background:#0f172a;color:#e2e8f0}
.err{color:#f87171;margin:0}
.muted{color:#94a3b8}
.small{font-size:13px}
@media (max-width:600px){.tankRow{flex-direction:column;align-items:center}.tankStats{width:100%}}
`;

function LoginCard() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setError(error.message);
    setBusy(false);
  }

  return (
    <div className="app">
      <div className="login-wrap">
        <form className="login" onSubmit={submit}>
          <h1>Pumping Station</h1>
          <p className="muted small">Sign in to view the station</p>
          <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          {error && <p className="err">{error}</p>}
          <button disabled={busy}>{busy ? "Signing in..." : "Sign in"}</button>
        </form>
      </div>
    </div>
  );
}

function Stat({ label, value, unit, tone }: { label: string; value: string; unit?: string; tone?: "good" | "bad" | "warn" }) {
  return (
    <div className="stat">
      <div className="sl">{label}</div>
      <div className={`sv ${tone ?? ""}`}>
        {value}
        {unit && <small> {unit}</small>}
      </div>
    </div>
  );
}

function Pill({ label, on }: { label: string; on: boolean }) {
  return (
    <span className={`pill ${on ? "on" : ""}`}>
      <i />
      {label}: {on ? "ON" : "OFF"}
    </span>
  );
}

function TankGauge({ label, tank, lowMark }: { label: string; tank: Tank; lowMark: number }) {
  const pct = Math.max(0, Math.min(100, tank.pct ?? 0));
  const color = !tank.valid ? "#475569" : pct <= 15 ? "#ef4444" : pct <= 30 ? "#f59e0b" : "#22d3ee";
  return (
    <div className="card">
      <div className="ct">{label}</div>
      <div className="tankRow">
        <div className="tankOuter">
          <div className="tankFill" style={{ height: `${pct}%`, background: color }} />
          <div className="tankMark" style={{ bottom: `${lowMark}%` }} />
          <span className="tankPct">{tank.valid ? `${fmt(tank.pct, 0)}%` : "NO SIGNAL"}</span>
        </div>
        <div className="tankStats">
          <Stat label="Distance" value={fmt(tank.dist_cm)} unit="cm" />
          <Stat label="Level" value={fmt(tank.level_cm)} unit="cm" />
          <Stat label="Volume" value={fmt(tank.vol_l, 0)} unit="L" />
        </div>
      </div>
    </div>
  );
}

function LineChart({
  title,
  series,
  yMin,
  yMax,
  unit,
}: {
  title: string;
  series: { name: string; color: string; values: (number | null)[] }[];
  yMin: number;
  yMax: number;
  unit: string;
}) {
  const W = 640;
  const H = 200;
  const P = 30;
  const len = Math.max(0, ...series.map((s) => s.values.length));
  const x = (i: number) => P + (len <= 1 ? 0 : (i * (W - 2 * P)) / (len - 1));
  const y = (v: number) => {
    const c = Math.min(yMax, Math.max(yMin, v));
    return H - P - ((c - yMin) / (yMax - yMin)) * (H - 2 * P);
  };
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => yMin + f * (yMax - yMin));

  return (
    <div className="card">
      <div className="ct">{title}</div>
      <svg viewBox={`0 0 ${W} ${H}`} className="chart">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={P} x2={W - P} y1={y(t)} y2={y(t)} className="grid" />
            <text x={4} y={y(t) + 4} className="ax">
              {t.toFixed(0)}
            </text>
          </g>
        ))}
        {series.map((s) => {
          let d = "";
          s.values.forEach((v, i) => {
            if (v === null) return;
            const startSegment = i === 0 || s.values[i - 1] === null;
            d += `${startSegment ? "M" : "L"}${x(i).toFixed(1)} ${y(v).toFixed(1)} `;
          });
          return (
            <path
              key={s.name}
              d={d}
              fill="none"
              stroke={s.color}
              strokeWidth={2.5}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          );
        })}
      </svg>
      <div className="legend">
        {series.map((s) => (
          <span key={s.name}>
            <i style={{ background: s.color }} />
            {s.name}
          </span>
        ))}
        <em>{unit}</em>
      </div>
      {len < 2 && <p className="muted small">Collecting data. The chart fills in as readings arrive.</p>}
    </div>
  );
}

function Dashboard() {
  const [latest, setLatest] = useState<Telemetry | null>(null);
  const [latestAt, setLatestAt] = useState(0);
  const [history, setHistory] = useState<Point[]>([]);
  const [now, setNow] = useState(Date.now());
  const [msg, setMsg] = useState("");

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    // Uses the time the browser received the update, so the station's clock doesn't matter.
    const apply = (d: Telemetry) => {
      const at = Date.now();
      setLatest(d);
      setLatestAt(at);
      setHistory((h) => {
        const p: Point = {
          t: at,
          up: d.upper?.pct ?? null,
          lo: d.lower?.pct ?? null,
          qin: d.q_in_lpm ?? null,
          qout: d.q_out_lpm ?? null,
        };
        return [...h, p].slice(-MAX_POINTS);
      });
    };

    supabase
      .from("telemetry")
      .select("data")
      .eq("station_id", STATION_ID)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.data) apply(data.data as Telemetry);
      });

    const channel = supabase
      .channel(`telemetry-${STATION_ID}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "telemetry", filter: `station_id=eq.${STATION_ID}` },
        (payload) => {
          const row = payload.new as { data?: Telemetry };
          if (row?.data) apply(row.data);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const stale = !latest || now - latestAt > STALE_AFTER_MS;
  const secondsAgo = latest ? Math.round((now - latestAt) / 1000) : null;

  const alarms: string[] = [];
  if (latest) {
    if (latest.estop) alarms.push("E-STOP");
    if (latest.dry) alarms.push("LOWER TANK DRY");
    if (latest.sensor_fault) alarms.push("SENSOR FAULT");
    if (latest.fault !== "NONE") alarms.push(`FAULT: ${latest.fault}`);
  }

  async function send(cmd: Record<string, string>) {
    const { error } = await supabase.from("commands").insert({ station_id: STATION_ID, cmd });
    setMsg(error ? `Command failed: ${error.message}` : "Command sent");
    setTimeout(() => setMsg(""), 3000);
  }

  const flowMax = Math.max(10, ...history.flatMap((p) => [p.qin ?? 0, p.qout ?? 0])) * 1.2;

  return (
    <div className="app">
      <div className="wrap">
        <header className="top">
          <div>
            <h1>
              Pumping Station <span className="sid">{STATION_ID}</span>
            </h1>
            <p className="muted small">{latest ? `Station time ${latest.time}` : "Waiting for data..."}</p>
          </div>
          <div className="row">
            <span className={`badge ${stale ? "bad" : "good"}`}>{stale ? "NO RECENT DATA" : "LIVE"}</span>
            {latest && (
              <span className="muted small">
                {secondsAgo}s ago · WiFi {latest.rssi} dBm
              </span>
            )}
            <button className="ghost" onClick={() => supabase.auth.signOut()}>
              Sign out
            </button>
          </div>
        </header>

        {alarms.length > 0 && <div className="alarm">⚠ {alarms.join(" · ")}</div>}

        <section className="grid4">
          <Stat label="Mode" value={latest?.mode ?? "--"} />
          <Stat label="Strategy" value={latest?.strategy ?? "--"} />
          <Stat label="Uptime" value={latest ? hms(latest.uptime_s) : "--"} />
          <Stat label="Energy (est.)" value={fmt(latest?.energy_kwh_est, 3)} unit="kWh" />
        </section>

        <section className="grid2">
          <TankGauge label="Upper tank" tank={latest?.upper ?? EMPTY_TANK} lowMark={latest?.sp_low ?? 30} />
          <TankGauge label="Lower tank" tank={latest?.lower ?? EMPTY_TANK} lowMark={15} />
        </section>

        <section className="grid4">
          <Stat label="Flow in" value={fmt(latest?.q_in_lpm)} unit="L/min" />
          <Stat label="Flow out" value={fmt(latest?.q_out_lpm)} unit="L/min" />
          <Stat label="Total in" value={fmt(latest?.v_in_l)} unit="L" />
          <Stat label="Total out" value={fmt(latest?.v_out_l)} unit="L" />
        </section>

        <section className="grid4">
          <Stat label="Level rate" value={fmt(latest?.dvdt_lpm)} unit="L/min" />
          <Stat
            label="Balance error"
            value={fmt(latest?.bal_err_lpm, 2)}
            unit="L/min"
            tone={latest && latest.bal_err_lpm !== null && Math.abs(latest.bal_err_lpm) > 1 ? "warn" : undefined}
          />
          <Stat label="Cumulative error" value={fmt(latest?.cum_bal_err_l, 2)} unit="L" />
          <Stat label="Setpoints" value={latest ? `${latest.sp_low}–${latest.sp_high}` : "--"} unit="%" />
        </section>

        <section className="grid2">
          <LineChart
            title="Tank levels"
            unit="%"
            yMin={0}
            yMax={100}
            series={[
              { name: "Upper", color: "#22d3ee", values: history.map((p) => p.up) },
              { name: "Lower", color: "#a78bfa", values: history.map((p) => p.lo) },
            ]}
          />
          <LineChart
            title="Flow"
            unit="L/min"
            yMin={0}
            yMax={flowMax}
            series={[
              { name: "In", color: "#4ade80", values: history.map((p) => p.qin) },
              { name: "Out", color: "#f472b6", values: history.map((p) => p.qout) },
            ]}
          />
        </section>

        <section className="card">
          <div className="ct">Equipment</div>
          <div className="pills">
            <Pill label="Pump 1" on={!!latest?.p1} />
            <Pill label="Pump 2" on={!!latest?.p2} />
            <Pill label="Valve 1" on={!!latest?.v1} />
            <Pill label="Valve 2" on={!!latest?.v2} />
            <Pill label="Outlet valve" on={!!latest?.v3} />
          </div>
          <p className="muted small">
            Run time: P1 {hms(latest?.p1_run_s ?? 0)} · P2 {hms(latest?.p2_run_s ?? 0)}
          </p>
        </section>

        <section className="card">
          <div className="ct">Controls</div>
          <div className="btns">
            <button onClick={() => send({ mode: "auto" })}>Auto</button>
            <button onClick={() => send({ mode: "manual" })}>Manual</button>
            <button onClick={() => send({ strat: "alt" })}>Alternate</button>
            <button onClick={() => send({ strat: "dual" })}>Dual pump</button>
            <button onClick={() => send({ reset: "1" })}>Reset fault</button>
          </div>
          <div className="btns">
            <button onClick={() => send({ p1: "1" })}>P1 on</button>
            <button onClick={() => send({ p1: "0" })}>P1 off</button>
            <button onClick={() => send({ p2: "1" })}>P2 on</button>
            <button onClick={() => send({ p2: "0" })}>P2 off</button>
            <button onClick={() => send({ out: "1" })}>Outlet open</button>
            <button onClick={() => send({ out: "0" })}>Outlet close</button>
          </div>
          <p className="muted small">Pump and valve buttons only work in Manual mode.</p>
          {msg && <p className="muted small">{msg}</p>}
        </section>
      </div>
    </div>
  );
}

export default function Page() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  return (
    <>
      <style>{CSS}</style>
      {session === undefined && (
        <div className="app">
          <p className="muted">Loading...</p>
        </div>
      )}
      {session === null && <LoginCard />}
      {session && <Dashboard />}
    </>
  );
}