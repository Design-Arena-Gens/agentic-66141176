"use client";

import { useEffect, useMemo, useState } from "react";
import { Line } from "react-chartjs-2";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend
} from "chart.js";
import type { ChartData, ChartOptions, TooltipItem } from "chart.js";
import type { ForecastOutput } from "@/lib/forecast";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend);

const formatUsd = (value: number) =>
  value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2
  });

type FormState = {
  horizon: number;
  smoothingWindow: number;
  confidence: number;
};

const defaultState: FormState = {
  horizon: 7,
  smoothingWindow: 5,
  confidence: 0.9
};

export default function Page() {
  const [formState, setFormState] = useState<FormState>(defaultState);
  const [forecast, setForecast] = useState<ForecastOutput | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadForecast = async (state: FormState) => {
    try {
      setLoading(true);
      setError(null);
      const response = await fetch("/api/forecast", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(state)
      });
      if (!response.ok) {
        throw new Error(`Request failed with status ${response.status}`);
      }
      const data = (await response.json()) as ForecastOutput;
      setForecast(data);
    } catch (err) {
      console.error(err);
      setError("Unable to build forecast. Please retry in a moment.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadForecast(formState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const chartData = useMemo<ChartData<"line"> | null>(() => {
    if (!forecast) return null;
    const historicalSlice = forecast.historical.slice(-60);
    const labels = [
      ...historicalSlice.map((point) => point.date),
      ...forecast.predictions.map((point) => point.date)
    ];
    const historicalLookup = new Map(historicalSlice.map((point) => [point.date, point.close] as const));
    const predictionLookup = new Map(
      forecast.predictions.map((point) => [point.date, point.close] as const)
    );
    const historical = labels.map((label) =>
      historicalLookup.has(label) ? historicalLookup.get(label) ?? null : null
    );
    const predicted = labels.map((label) => predictionLookup.get(label) ?? null);
    return {
      labels,
      datasets: [
        {
          label: "Historical",
          data: historical,
          borderColor: "rgba(250, 204, 21, 0.9)",
          backgroundColor: "rgba(250, 204, 21, 0.25)",
          tension: 0.3,
          pointRadius: 0
        },
        {
          label: "Forecast",
          data: predicted,
          borderColor: "rgba(59, 130, 246, 0.9)",
          backgroundColor: "rgba(59, 130, 246, 0.2)",
          borderDash: [6, 6],
          tension: 0.25,
          pointRadius: 0
        }
      ]
    };
  }, [forecast]);

  const chartOptions = useMemo<ChartOptions<"line">>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          labels: {
            color: "#e2e8f0"
          }
        },
        tooltip: {
          callbacks: {
            label: (context: TooltipItem<"line">) => {
              const value = context.parsed.y;
              if (value === null || typeof value === "undefined") return "";
              return `${context.dataset.label ?? ""}: ${formatUsd(value)}`;
            }
          }
        }
      },
      scales: {
        x: {
          ticks: {
            color: "#cbd5f5",
            maxRotation: 0,
            autoSkipPadding: 15
          },
          grid: {
            color: "rgba(148, 163, 184, 0.1)"
          }
        },
        y: {
          ticks: {
            color: "#cbd5f5",
            callback: (value: number | string) =>
              typeof value === "number" ? formatUsd(value) : value
          },
          grid: {
            color: "rgba(148, 163, 184, 0.08)"
          }
        }
      }
    }),
    []
  );

  return (
    <main>
      <header>
        <h1>XAUUSD Forecast Lab</h1>
        <p>
          Adaptive gold price outlook combining trend-following, smoothing, and volatility-aware
          scenario bands. Tune the forecast inputs to stress-test potential price paths.
        </p>
      </header>

      <section>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void loadForecast(formState);
          }}
        >
          <label>
            Forecast horizon (days)
            <input
              type="number"
              min={1}
              max={21}
              value={formState.horizon}
              onChange={(event) =>
                setFormState((prev) => ({ ...prev, horizon: Number(event.target.value) }))
              }
            />
          </label>
          <label>
            Smoothing window
            <input
              type="number"
              min={3}
              max={20}
              value={formState.smoothingWindow}
              onChange={(event) =>
                setFormState((prev) => ({
                  ...prev,
                  smoothingWindow: Number(event.target.value)
                }))
              }
            />
          </label>
          <label>
            Confidence level
            <select
              value={formState.confidence}
              onChange={(event) =>
                setFormState((prev) => ({
                  ...prev,
                  confidence: Number(event.target.value)
                }))
              }
            >
              <option value={0.68}>68% (1σ)</option>
              <option value={0.9}>90%</option>
              <option value={0.95}>95%</option>
              <option value={0.99}>99%</option>
            </select>
          </label>
          <button type="submit" disabled={loading}>
            {loading ? "Generating..." : "Update Forecast"}
          </button>
        </form>
        {error && <div className="alert">{error}</div>}
      </section>

      {forecast && (
        <section className="dashboard-grid">
          <div className="card" style={{ height: 420 }}>
            <h3>Price Trajectory</h3>
            {chartData ? <Line data={chartData} options={chartOptions} /> : <p>Loading chart…</p>}
          </div>

          <div className="card metrics">
            <h3>Key Metrics</h3>
            <div className="metric">
              <span>Last close</span>
              <span>{formatUsd(forecast.diagnostics.lastClose)}</span>
            </div>
            <div className="metric">
              <span>Projected change</span>
              <span>
                {(forecast.diagnostics.projectedChangePct >= 0 ? "+" : "-") +
                  Math.abs(forecast.diagnostics.projectedChangePct * 100).toFixed(2)}%
              </span>
            </div>
            <div className="metric">
              <span>Trend slope</span>
              <span>{forecast.diagnostics.trendSlope.toFixed(2)}</span>
            </div>
            <div className="metric">
              <span>Annualized volatility</span>
              <span>{(forecast.diagnostics.volatility * 100).toFixed(2)}%</span>
            </div>
            <div className="metric">
              <span>Confidence band</span>
              <span>±{(forecast.diagnostics.confidenceBand * 100).toFixed(2)}%</span>
            </div>
            <div className="metric">
              <span>Detected regime</span>
              <span>{forecast.diagnostics.regime}</span>
            </div>
          </div>

          <div className="card">
            <h3>Quant Commentary</h3>
            <ul>
              {forecast.commentary.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <div className="alert">
              Markets are uncertain. Use this tool alongside macro fundamentals, flow data, and risk
              controls. Nothing here constitutes investment advice.
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
