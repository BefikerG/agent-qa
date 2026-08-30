"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { DemoConnectStatus, DemoRunResult, DemoScenarioOption } from "@/orchestration";

type Stage = "connect" | "define" | "run" | "understand";
type AppState = "idle" | "connecting" | "ready" | "running" | "completed" | "failed";

const STAGES: Stage[] = ["connect", "define", "run", "understand"];

function verdictTone(value: string): string {
  const v = value.toLowerCase();
  if (v.includes("pass") || v === "equivalent" || v.includes("success") || v.includes("ready_under")) {
    return "ok";
  }
  if (v.includes("fail") || v.includes("not_ready") || v.includes("not_equivalent")) {
    return "danger";
  }
  if (v.includes("inconclusive") || v.includes("insufficient") || v.includes("mixed")) {
    return "warn";
  }
  return "ink";
}

export default function DemoCockpit() {
  const [appState, setAppState] = useState<AppState>("idle");
  const [stage, setStage] = useState<Stage>("connect");
  const [connect, setConnect] = useState<DemoConnectStatus | null>(null);
  const [scenarios, setScenarios] = useState<DemoScenarioOption[]>([]);
  const [selectedScenario, setSelectedScenario] = useState<string>("add_to_cart_pass");
  const [executionSource, setExecutionSource] = useState<"fixture" | "runners">("fixture");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DemoRunResult | null>(null);
  const [showEvidence, setShowEvidence] = useState(false);

  const selected = useMemo(
    () => scenarios.find((s) => s.scenarioId === selectedScenario) ?? null,
    [scenarios, selectedScenario]
  );

  const loadConnect = useCallback(async () => {
    setAppState("connecting");
    setError(null);
    try {
      const [connectRes, scenarioRes] = await Promise.all([
        fetch("/api/connect"),
        fetch("/api/scenarios")
      ]);
      if (!connectRes.ok || !scenarioRes.ok) {
        throw new Error("Failed to load connection or scenario catalog.");
      }
      const connectJson = (await connectRes.json()) as DemoConnectStatus;
      const scenarioJson = (await scenarioRes.json()) as {
        scenarios: DemoScenarioOption[];
      };
      setConnect(connectJson);
      setScenarios(scenarioJson.scenarios);
      setAppState("ready");
      setStage("define");
    } catch (err) {
      setAppState("failed");
      setError(err instanceof Error ? err.message : "Connection failed.");
    }
  }, []);

  useEffect(() => {
    void loadConnect();
  }, [loadConnect]);

  async function runAudit() {
    setAppState("running");
    setStage("run");
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/demo/run", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          scenarioId: selectedScenario,
          executionSource,
          modes: ["browser", "webmcp"]
        })
      });
      const json = (await res.json()) as DemoRunResult & { message?: string };
      if (!res.ok) {
        throw new Error(json.message ?? "Run failed.");
      }
      setResult(json);
      setAppState("completed");
      setStage("understand");
    } catch (err) {
      setAppState("failed");
      setError(err instanceof Error ? err.message : "Run failed.");
    }
  }

  return (
    <main className="shell">
      <header className="hero">
        <p className="kicker">Agent QA · Demo / Readiness</p>
        <h1>Evidence cockpit</h1>
        <p className="lede">
          Connect a reference environment, define a commerce task, run Browser and WebMCP side by
          side, then understand equivalence, correctness, benchmark outcome, and diagnosis — without
          inventing a second evaluation engine.
        </p>
      </header>

      <nav className="stages" aria-label="Workflow stages">
        {STAGES.map((s) => (
          <button
            key={s}
            type="button"
            className={stage === s ? "stage active" : "stage"}
            onClick={() => setStage(s)}
            aria-current={stage === s ? "step" : undefined}
          >
            {s}
          </button>
        ))}
      </nav>

      <p className="state-line" role="status">
        Application state: <strong>{appState}</strong>
        {connect ? ` · Evidence source: ${connect.sourceLabel}` : null}
      </p>

      {error ? (
        <div className="banner danger" role="alert">
          <strong>Error</strong>
          <p>{error}</p>
        </div>
      ) : null}

      {stage === "connect" ? (
        <section className="panel" aria-labelledby="connect-title">
          <h2 id="connect-title">Connect</h2>
          {!connect ? (
            <p>Checking reference environment…</p>
          ) : (
            <>
              <dl className="facts">
                <div>
                  <dt>Environment</dt>
                  <dd>{connect.displayName}</dd>
                </div>
                <div>
                  <dt>Kind</dt>
                  <dd>Reference benchmark fixture (not live production)</dd>
                </div>
                <div>
                  <dt>Configured URL</dt>
                  <dd className="mono">{connect.storefrontUrl}</dd>
                </div>
                <div>
                  <dt>Browser mode</dt>
                  <dd>{connect.browserAvailable ? "Available" : "Unavailable"}</dd>
                </div>
                <div>
                  <dt>WebMCP mode</dt>
                  <dd>{connect.webmcpAvailable ? "Available" : "Unavailable"}</dd>
                </div>
                <div>
                  <dt>Ready to run</dt>
                  <dd>{connect.readyToRun ? "Yes" : "No"}</dd>
                </div>
              </dl>
              <ul className="caveats">
                {connect.caveats.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
              <button type="button" className="primary" onClick={() => setStage("define")}>
                Continue to Define
              </button>
            </>
          )}
        </section>
      ) : null}

      {stage === "define" ? (
        <section className="panel" aria-labelledby="define-title">
          <h2 id="define-title">Define</h2>
          <label className="field">
            <span>Benchmark scenario</span>
            <select
              value={selectedScenario}
              onChange={(e) => setSelectedScenario(e.target.value)}
              aria-label="Select benchmark scenario"
            >
              {scenarios.map((s) => (
                <option key={s.scenarioId} value={s.scenarioId}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          {selected ? (
            <dl className="facts">
              <div>
                <dt>Task</dt>
                <dd>{selected.goal}</dd>
              </div>
              <div>
                <dt>Expected</dt>
                <dd>
                  <ul>
                    {selected.expectedChecks.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                </dd>
              </div>
              <div>
                <dt>Run modes</dt>
                <dd>Browser · WebMCP</dd>
              </div>
              <div>
                <dt>Notes</dt>
                <dd>{selected.notes}</dd>
              </div>
            </dl>
          ) : null}
          <label className="field">
            <span>Execution source</span>
            <select
              value={executionSource}
              onChange={(e) => setExecutionSource(e.target.value as "fixture" | "runners")}
              aria-label="Select execution source"
            >
              <option value="fixture">Deterministic fixture artifacts (labeled)</option>
              <option value="runners">Live fixture runners (Playwright + WebMCP fixture)</option>
            </select>
          </label>
          <div className="actions">
            <button type="button" className="ghost" onClick={() => setStage("connect")}>
              Back
            </button>
            <button type="button" className="primary" onClick={() => void runAudit()}>
              Run Browser + WebMCP
            </button>
          </div>
        </section>
      ) : null}

      {stage === "run" ? (
        <section className="panel" aria-labelledby="run-title">
          <h2 id="run-title">Run</h2>
          {appState === "running" ? (
            <p className="loading" role="status">
              Running Browser and WebMCP lanes through the existing evaluation stack…
            </p>
          ) : (
            <p>Execution finished. Open Understand for the analytical chain.</p>
          )}
          <div className="lanes">
            <article className="lane">
              <h3>Browser</h3>
              <p>{result?.lanes.browser?.runnerStatus ?? (appState === "running" ? "running…" : "idle")}</p>
            </article>
            <article className="lane">
              <h3>WebMCP</h3>
              <p>{result?.lanes.webmcp?.runnerStatus ?? (appState === "running" ? "running…" : "idle")}</p>
            </article>
          </div>
          {result ? (
            <button type="button" className="primary" onClick={() => setStage("understand")}>
              View results
            </button>
          ) : null}
        </section>
      ) : null}

      {stage === "understand" && result ? (
        <section className="panel" aria-labelledby="understand-title">
          <h2 id="understand-title">Understand</h2>

          <div className="banner info">
            <strong>Evidence provenance</strong>
            <p>
              Source label: <span className="mono">{result.sourceLabel}</span> · Execution:{" "}
              <span className="mono">{result.executionSource}</span>
            </p>
            <p>{result.environment.note}</p>
          </div>

          <div className="result-grid">
            <article>
              <h3>Benchmark outcome</h3>
              <p className={`tone ${verdictTone(result.benchmark.outcome)}`} data-testid="benchmark-outcome">
                {result.benchmark.outcomeLabel}
              </p>
              <p className="mono subtle">{result.benchmark.outcome}</p>
              <p>{result.benchmark.summary}</p>
            </article>
            <article>
              <h3>Equivalence (M7)</h3>
              <p className={`tone ${verdictTone(result.equivalence.status)}`} data-testid="equivalence">
                {result.equivalence.status.replaceAll("_", " ")}
              </p>
              <p className="subtle">Equivalent ≠ Correct</p>
              <p>{result.equivalence.summary}</p>
            </article>
            <article>
              <h3>Readiness</h3>
              <p className={`tone ${verdictTone(result.readiness.label)}`} data-testid="readiness-label">
                {result.readiness.labelDisplay}
              </p>
              {result.readiness.provisionalScore !== undefined ? (
                <p>
                  Provisional score: {result.readiness.provisionalScore}%{" "}
                  <span className="subtle">(MVP / provisional — not an industry benchmark)</span>
                </p>
              ) : (
                <p className="subtle">No provisional percentage — insufficient valid evaluated runs.</p>
              )}
              <ul>
                {result.readiness.statusLines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </article>
          </div>

          <div className="lanes" data-testid="mode-lanes">
            <article className="lane">
              <h3>Browser</h3>
              <p>
                Correctness:{" "}
                <strong className={`tone ${verdictTone(result.lanes.browser?.evaluationVerdict ?? "")}`}>
                  {result.lanes.browser?.evaluationVerdict}
                </strong>
              </p>
              <p>Outcome: {result.lanes.browser?.outcome}</p>
              <p>Final state: {result.lanes.browser?.finalStateCorrectness}</p>
              <p className="subtle">{result.lanes.browser?.explanation}</p>
              {result.lanes.browser?.browserActionCount !== undefined ? (
                <p className="mono">browser actions: {result.lanes.browser.browserActionCount}</p>
              ) : null}
            </article>
            <article className="lane">
              <h3>WebMCP</h3>
              <p>
                Correctness:{" "}
                <strong className={`tone ${verdictTone(result.lanes.webmcp?.evaluationVerdict ?? "")}`}>
                  {result.lanes.webmcp?.evaluationVerdict}
                </strong>
              </p>
              <p>Outcome: {result.lanes.webmcp?.outcome}</p>
              <p>Final state: {result.lanes.webmcp?.finalStateCorrectness}</p>
              <p className="subtle">{result.lanes.webmcp?.explanation}</p>
              {result.lanes.webmcp?.webmcpCapabilityCallCount !== undefined ? (
                <p className="mono">
                  webmcp capability calls: {result.lanes.webmcp.webmcpCapabilityCallCount}
                </p>
              ) : null}
            </article>
          </div>

          <div className="diagnosis-block" data-testid="diagnosis">
            <h3>Diagnosis & recommendation (M10)</h3>
            {result.diagnoses.length === 0 ? (
              <p>No failure diagnosis — both modes passed evaluation.</p>
            ) : (
              result.diagnoses.map((d, index) => (
                <div key={`${d.ruleId}-${index}`} className="diagnosis-card">
                  <p className="mono subtle">
                    {d.mode ?? "mode"} · {d.ruleId} · confidence {d.confidence}
                  </p>
                  <p>
                    <strong>Observed</strong> (evidence): {d.observed}
                  </p>
                  <p>
                    <strong>Impact</strong>: {d.impact}
                  </p>
                  <p>
                    <strong>Likely cause</strong>{" "}
                    <em className="inference">(inference — not a confirmed fact)</em>: {d.likelyCause}
                  </p>
                  <p>
                    <strong>Recommendation</strong>: {d.recommendation}
                  </p>
                </div>
              ))
            )}
          </div>

          <div>
            <button
              type="button"
              className="ghost"
              aria-expanded={showEvidence}
              onClick={() => setShowEvidence((v) => !v)}
            >
              {showEvidence ? "Hide evidence details" : "Show evidence details"}
            </button>
            {showEvidence ? (
              <div className="evidence" data-testid="evidence">
                <h3>Evidence</h3>
                <p className="mono">
                  comparison={result.comparisonResultId} · benchmark={result.benchmarkResultId}
                </p>
                <h4>Browser evidence refs</h4>
                <ul>
                  {(result.lanes.browser?.evidenceRefs ?? []).map((ref) => (
                    <li key={`b-${ref.evidenceKind}-${ref.id}`} className="mono">
                      {ref.evidenceKind}:{ref.id}
                      {ref.summary ? ` — ${ref.summary}` : ""}
                    </li>
                  ))}
                </ul>
                <h4>WebMCP evidence refs</h4>
                <ul>
                  {(result.lanes.webmcp?.evidenceRefs ?? []).map((ref) => (
                    <li key={`w-${ref.evidenceKind}-${ref.id}`} className="mono">
                      {ref.evidenceKind}:{ref.id}
                      {ref.summary ? ` — ${ref.summary}` : ""}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>

          <div className="actions">
            <button type="button" className="ghost" onClick={() => setStage("define")}>
              Run another scenario
            </button>
          </div>
        </section>
      ) : null}

      {stage === "understand" && !result ? (
        <section className="panel">
          <h2>Understand</h2>
          <p>No completed run yet. Define a scenario and run Browser + WebMCP first.</p>
          <button type="button" className="primary" onClick={() => setStage("define")}>
            Go to Define
          </button>
        </section>
      ) : null}

      <style jsx>{`
        .shell {
          max-width: 1080px;
          margin: 0 auto;
          padding: 2.5rem 1.25rem 4rem;
        }
        .hero h1 {
          font-family: var(--display);
          font-size: clamp(2.4rem, 5vw, 3.6rem);
          line-height: 1.05;
          margin: 0.2rem 0 0.75rem;
          letter-spacing: -0.02em;
        }
        .kicker {
          text-transform: uppercase;
          letter-spacing: 0.12em;
          font-size: 0.75rem;
          color: var(--ink-soft);
          margin: 0;
        }
        .lede {
          max-width: 46rem;
          color: var(--ink-soft);
          font-size: 1.05rem;
          line-height: 1.55;
        }
        .stages {
          display: flex;
          flex-wrap: wrap;
          gap: 0.5rem;
          margin: 1.75rem 0 0.75rem;
        }
        .stage {
          border: 1px solid var(--line);
          background: var(--surface);
          color: var(--ink);
          padding: 0.45rem 0.85rem;
          border-radius: 999px;
          text-transform: capitalize;
          cursor: pointer;
        }
        .stage.active {
          background: var(--accent);
          border-color: var(--accent);
          color: white;
        }
        .state-line {
          color: var(--ink-soft);
          font-size: 0.92rem;
        }
        .panel {
          margin-top: 1rem;
          background: color-mix(in srgb, var(--surface) 92%, white);
          border: 1px solid var(--line);
          border-radius: 18px;
          padding: 1.25rem 1.35rem 1.5rem;
          box-shadow: 0 18px 40px rgba(21, 32, 40, 0.05);
        }
        .panel h2 {
          font-family: var(--display);
          margin: 0 0 1rem;
          font-size: 1.7rem;
        }
        .facts {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
          gap: 0.9rem 1.2rem;
          margin: 0 0 1rem;
        }
        .facts dt {
          font-size: 0.75rem;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: var(--ink-soft);
        }
        .facts dd {
          margin: 0.2rem 0 0;
        }
        .facts ul {
          margin: 0.2rem 0 0;
          padding-left: 1.1rem;
        }
        .field {
          display: grid;
          gap: 0.35rem;
          margin-bottom: 1rem;
        }
        .field select {
          border: 1px solid var(--line);
          border-radius: 10px;
          padding: 0.65rem 0.75rem;
          background: white;
        }
        .actions {
          display: flex;
          flex-wrap: wrap;
          gap: 0.65rem;
          margin-top: 1rem;
        }
        .primary,
        .ghost {
          border-radius: 999px;
          padding: 0.65rem 1.1rem;
          cursor: pointer;
          border: 1px solid transparent;
        }
        .primary {
          background: var(--accent);
          color: white;
        }
        .primary:hover {
          background: var(--accent-deep);
        }
        .ghost {
          background: transparent;
          border-color: var(--line);
          color: var(--ink);
        }
        .lanes,
        .result-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
          gap: 0.85rem;
          margin: 1rem 0;
        }
        .lane,
        .result-grid article,
        .diagnosis-card {
          border: 1px solid var(--line);
          border-radius: 14px;
          padding: 0.9rem 1rem;
          background: white;
        }
        .tone.ok {
          color: var(--ok);
        }
        .tone.danger {
          color: var(--danger);
        }
        .tone.warn {
          color: var(--warn);
        }
        .mono {
          font-family: var(--mono);
          font-size: 0.86rem;
        }
        .subtle {
          color: var(--ink-soft);
        }
        .inference {
          color: var(--warn);
          font-style: italic;
        }
        .banner {
          border-radius: 12px;
          padding: 0.85rem 1rem;
          margin-bottom: 1rem;
          border: 1px solid var(--line);
          background: #fff8e8;
        }
        .banner.danger {
          background: #f8ecec;
          border-color: #e2bdbd;
        }
        .banner.info {
          background: #eef6f3;
          border-color: #b9d7cf;
        }
        .caveats {
          color: var(--ink-soft);
          padding-left: 1.1rem;
        }
        .loading {
          font-weight: 500;
        }
        .evidence {
          margin-top: 0.75rem;
          border-top: 1px dashed var(--line);
          padding-top: 0.75rem;
        }
        @media (max-width: 640px) {
          .shell {
            padding: 1.5rem 1rem 3rem;
          }
        }
      `}</style>
    </main>
  );
}
