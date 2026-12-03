import { ComingSoon } from "@/components/ComingSoon";
import type { CapstoneProbe, DagNode } from "@/lib/capstone-helpers";
import { loadLatest } from "@/lib/capstone-store";
import { simulateAll } from "@/lib/capstone-simulate";

export const metadata = { title: "Capstone" };
export const dynamic = "force-dynamic";

function histogram(values: number[], lo: number, hi: number, nBins: number) {
  const counts = new Array(nBins).fill(0);
  const w = (hi - lo) / nBins || 1;
  for (const v of values) {
    let i = Math.floor((v - lo) / w);
    if (i < 0) i = 0;
    if (i >= nBins) i = nBins - 1;
    counts[i]++;
  }
  return counts;
}

function OutcomeChart({
  labels,
  series,
  limit,
  unit,
}: {
  labels: string[];
  series: number[][];
  limit: number;
  unit: string;
}) {
  const all = series.flat();
  const lo = Math.min(limit, ...all);
  const hi = Math.max(limit, ...all);
  const pad = (hi - lo) * 0.08 || 50;
  const minX = lo - pad;
  const maxX = hi + pad;
  const nBins = 40;
  const bins = series.map((s) => histogram(s, minX, maxX, nBins));
  const peak = Math.max(...bins.flat(), 1);
  const W = 720;
  const rowH = 110;
  const left = 8;
  const right = 8;
  const top = 8;
  const innerW = W - left - right;
  const x = (v: number) => left + ((v - minX) / (maxX - minX)) * innerW;
  const limitX = x(limit);

  return (
    <figure data-capstone="outcome-chart" className="mt-4 rounded-lg border border-line bg-surface p-4">
      <svg
        viewBox={`0 0 ${W} ${top + bins.length * rowH + 28}`}
        width="100%"
        role="img"
        aria-label={`${labels.join(" and ")}: ${unit} in 10000 possible quarters, with a line at the ${Math.round(limit)} ${unit} target`}
      >
        {bins.map((counts, row) => {
          const y0 = top + row * rowH;
          const barMax = 72;
          return (
            <g key={labels[row]}>
              <text x={left} y={y0 + 14} className="fill-ink" fontSize="14" fontWeight="600">
                {labels[row]}
              </text>
              {counts.map((c, i) => {
                const bw = innerW / nBins;
                const h = (c / peak) * barMax;
                return (
                  <rect
                    key={i}
                    x={left + i * bw}
                    y={y0 + 20 + (barMax - h)}
                    width={Math.max(bw - 0.5, 0.5)}
                    height={h}
                    className="fill-accent"
                    opacity={0.75}
                  />
                );
              })}
              <line
                x1={limitX}
                x2={limitX}
                y1={y0 + 16}
                y2={y0 + 20 + barMax}
                className="stroke-ink"
                strokeWidth="2"
                strokeDasharray="4 3"
              />
            </g>
          );
        })}
        <text x={limitX} y={top + bins.length * rowH + 18} textAnchor="middle" className="fill-muted" fontSize="12">
          target: {Math.round(limit).toLocaleString("en-US")} {unit}
        </text>
      </svg>
      <figcaption className="mt-3 text-sm text-muted">
        Each row is 10,000 possible next quarters. Bars to the left of the dashed line are under the{" "}
        {Math.round(limit).toLocaleString("en-US")}-car target.
      </figcaption>
    </figure>
  );
}

const HISTORY_GROUPS = [
  { shop: 1, patrick: 1, label: "Shop 1, Patrick there" },
  { shop: 1, patrick: 0, label: "Shop 1, Patrick not there" },
  { shop: 2, patrick: 1, label: "Shop 2, Patrick there" },
  { shop: 2, patrick: 0, label: "Shop 2, Patrick not there" },
] as const;

function HistoryChart({ history }: { history: CapstoneProbe["history"] }) {
  const rows = history.map((r) => ({
    shop: Number(r.shop),
    patrick: Number(r.patrick),
    cars: Number(r.cars),
  }));
  const cars = rows.map((r) => r.cars);
  const lo = Math.min(...cars);
  const hi = Math.max(...cars);
  const pad = (hi - lo) * 0.08 || 2;
  const minX = lo - pad;
  const maxX = hi + pad;
  const W = 720;
  const rowH = 52;
  const left = 8;
  const innerW = W - 16;
  const x = (v: number) => left + ((v - minX) / (maxX - minX)) * innerW;
  const H = 28 + HISTORY_GROUPS.length * rowH;

  return (
    <figure
      data-capstone="all-data-chart"
      data-points={history.length}
      className="mt-4 rounded-lg border border-line bg-surface p-4"
    >
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Cars fixed on every past day, by shop">
        {HISTORY_GROUPS.map((g, gi) => {
          const y = 22 + gi * rowH;
          const dots = rows.filter((r) => r.shop === g.shop && r.patrick === g.patrick);
          return (
            <g key={g.label}>
              <text x={left} y={y} className="fill-muted" fontSize="11">
                {g.label} ({dots.length} days)
              </text>
              {dots.map((r, i) => (
                <circle
                  key={`${g.label}-${i}`}
                  cx={x(r.cars)}
                  cy={y + 16 + (i % 4) * 3}
                  r="3.5"
                  className="fill-accent"
                  opacity="0.75"
                />
              ))}
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-3 text-sm text-muted">
        One dot is one past day. Farther right means more cars that day.
      </figcaption>
    </figure>
  );
}

const DAG_ORDER = [
  "avg-shop-1-with",
  "avg-shop-2-without",
  "avg-shop-1-without",
  "avg-shop-2-with",
  "cars-shop-1-with",
  "cars-shop-2-without",
  "cars-shop-1-without",
  "cars-shop-2-with",
  "total-shop-1",
  "total-shop-2",
] as const;

const DAG_SHORT: Record<string, string> = {
  "avg-shop-1-with": "Shop 1 average, with you",
  "avg-shop-2-without": "Shop 2 average, without you",
  "avg-shop-1-without": "Shop 1 average, without you",
  "avg-shop-2-with": "Shop 2 average, with you",
  "cars-shop-1-with": "Shop 1 day, with you",
  "cars-shop-2-without": "Shop 2 day, without you",
  "cars-shop-1-without": "Shop 1 day, without you",
  "cars-shop-2-with": "Shop 2 day, with you",
  "total-shop-1": "Quarter total, you at Shop 1",
  "total-shop-2": "Quarter total, you at Shop 2",
};

function RecipeDag({ nodes, edges }: { nodes: DagNode[]; edges: [string, string][] }) {
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const numbered = DAG_ORDER.map((id, i) => ({ id, n: i + 1, node: byId[id] })).filter((x) => x.node);
  const numOf = Object.fromEntries(numbered.map((x) => [x.id, x.n]));

  const colX = [90, 250, 470, 630];
  const pos: Record<string, { x: number; y: number }> = {
    "avg-shop-1-with": { x: colX[0], y: 40 },
    "avg-shop-2-without": { x: colX[1], y: 40 },
    "avg-shop-1-without": { x: colX[2], y: 40 },
    "avg-shop-2-with": { x: colX[3], y: 40 },
    "cars-shop-1-with": { x: colX[0], y: 155 },
    "cars-shop-2-without": { x: colX[1], y: 155 },
    "cars-shop-1-without": { x: colX[2], y: 155 },
    "cars-shop-2-with": { x: colX[3], y: 155 },
    "total-shop-1": { x: (colX[0] + colX[1]) / 2, y: 280 },
    "total-shop-2": { x: (colX[2] + colX[3]) / 2, y: 280 },
  };
  const bw = 148;
  const bh = 52;

  return (
    <div data-capstone="dag" data-nodes={nodes.length} className="mt-6 rounded-lg border border-line bg-surface p-4">
      <svg viewBox="0 0 720 360" width="100%" role="img" aria-label="How a quarter's cars are built, step by step">
        <defs>
          <marker id="capstone-arrow" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
            <path d="M0,0 L8,4 L0,8 z" className="fill-ink" />
          </marker>
        </defs>
        {edges.map(([a, b]) => {
          const p = pos[a];
          const q = pos[b];
          if (!p || !q) return null;
          return (
            <line
              key={`${a}-${b}`}
              x1={p.x}
              y1={p.y + bh / 2}
              x2={q.x}
              y2={q.y - bh / 2}
              className="stroke-ink"
              strokeWidth="1.5"
              markerEnd="url(#capstone-arrow)"
            />
          );
        })}
        {numbered.map(({ id, n }) => {
          const p = pos[id];
          if (!p) return null;
          return (
            <g key={id}>
              <rect
                x={p.x - bw / 2}
                y={p.y - bh / 2}
                width={bw}
                height={bh}
                rx="6"
                className="fill-paper stroke-line"
                strokeWidth="1"
              />
              <text x={p.x} y={p.y - 6} textAnchor="middle" className="fill-ink" fontSize="11" fontWeight="700">
                {n}.
              </text>
              <text x={p.x} y={p.y + 12} textAnchor="middle" className="fill-ink" fontSize="11">
                {DAG_SHORT[id]}
              </text>
            </g>
          );
        })}
      </svg>
      <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-muted">
        {numbered.map(({ n, node }) => (
          <li key={n}>{node.plain}</li>
        ))}
      </ol>
    </div>
  );
}

export default async function CapstonePage() {
  const latest = await loadLatest();
  if (!latest) {
    return (
      <ComingSoon
        lane={5}
        title="Capstone: Live Decision Service"
        description="A report for Patrick on which shop to work at next quarter. Built after Lane 5."
      />
    );
  }

  const { probe, answer } = latest;
  const sim = simulateAll(probe);
  if (!sim) {
    return (
      <ComingSoon
        lane={5}
        title="Capstone: Live Decision Service"
        description="The recipe has not been simulated yet."
      />
    );
  }

  const unit = String(probe.scenario.params.unit);
  const chosen = probe.candidates.find((c) => c.id === answer.action)!;
  const other = probe.candidates.find((c) => c.id !== answer.action)!;
  const pickOut = answer.outcomes[chosen.id];
  const otherOut = answer.outcomes[other.id];
  const pickTypical = Math.round(pickOut.typical);
  const otherTypical = Math.round(otherOut.typical);
  const pickShort = Math.round(pickOut.chanceShort * 100);
  const otherShort = Math.round(otherOut.chanceShort * 100);
  const pickLow = Math.round(pickOut.low);
  const pickHigh = Math.round(pickOut.high);
  const otherLow = Math.round(otherOut.low);
  const otherHigh = Math.round(otherOut.high);
  const beats = Math.round(answer.chanceActionBeatsOther * 100);
  const target = Math.round(probe.limit.atLeast);
  const accept = Math.round(probe.limit.maxChance * 10);
  const thinnest = probe.dag.nodes
    .filter((n) => typeof n.basedOn === "number")
    .reduce((a, b) => ((b.basedOn ?? 99) < (a.basedOn ?? 99) ? b : a));
  const thinDays = thinnest.basedOn ?? 2;

  return (
    <main className="mx-auto max-w-3xl px-6 py-14">
      <p className="text-sm font-semibold uppercase tracking-[0.2em] text-accent">
        A note for {String(probe.scenario.params.reader)}
      </p>

      <section className="mt-4">
        <h1 className="text-4xl font-bold">
          <span data-capstone="recommendation" className="block">
            My advice: You should work at {chosen.label} next quarter. In a typical quarter, the two shops together fix
            about {pickTypical.toLocaleString("en-US")} cars, and you miss your {target.toLocaleString("en-US")}-car
            target only {pickShort} times in 100.
          </span>
        </h1>
        <p className="mt-3 text-sm text-muted">
          Choice{" "}
          <strong data-capstone="action">{answer.action}</strong>
          . Typical quarter:{" "}
          <strong data-capstone="typical-result">{Math.round(answer.outcomes[answer.action].typical)}</strong>{" "}
          {unit}. Under the target{" "}
          <strong data-capstone="chance-short">
            {Math.round(answer.outcomes[answer.action].chanceShort * 100)} in 100
          </strong>{" "}
          quarters.
        </p>
        <p className="mt-4 max-w-prose text-muted">{probe.scenario.narrative}</p>
      </section>

      <section className="mt-10">
        <h2 className="text-2xl font-bold">Why I would not pick {other.label}</h2>
        <p className="mt-3 max-w-prose text-muted">
          I get why {other.label} looks better. On a typical quarter it is about {otherTypical.toLocaleString("en-US")}{" "}
          cars, a little above {chosen.label}&apos;s {pickTypical.toLocaleString("en-US")}. I still would not pick it.{" "}
          {other.label} misses {target.toLocaleString("en-US")} about {otherShort} times in 100. You said you can live
          with about 10 misses in 100. The extra cars on a good quarter are not worth missing the target twice as often
          as you wanted.
        </p>
        <OutcomeChart
          labels={probe.candidates.map((c) => c.label)}
          series={probe.candidates.map((c) => sim[c.id])}
          limit={probe.limit.atLeast}
          unit={unit}
        />
      </section>

      <section className="mt-10">
        <h2 className="text-2xl font-bold">How sure can you be?</h2>
        <p data-capstone="uncertainty" className="mt-3 max-w-prose text-muted">
          I cannot tell you one exact number for next quarter. In 9 quarters out of 10, {chosen.label} lands between{" "}
          {pickLow.toLocaleString("en-US")} and {pickHigh.toLocaleString("en-US")} cars. {other.label} swings more, from{" "}
          {otherLow.toLocaleString("en-US")} to {otherHigh.toLocaleString("en-US")}. If both shops had the same quarter,{" "}
          {chosen.label} would still come out ahead only {beats} times in 100. I am choosing it because it is safer, not
          because it always wins. The part I trust least is Shop 1 on days you are there. I only have {thinDays} of those
          days. If you work there a few more weeks, I would know whether those days were a fluke, and that could change
          my mind. If you were okay with missing the target more than 10 times in 100, I would look at {other.label}{" "}
          again, because its good quarters are higher.
        </p>
      </section>

      <section className="mt-10">
        <h2 className="text-2xl font-bold">Where I got these numbers</h2>
        <p className="mt-3 max-w-prose text-muted">
          I used every day in your history. Each dot is one of those days. Then I ran the story below 10,000 times: first
          the shop averages we do not know exactly, then a working day, then the quarter total. Start at the bottom box
          for the shop I am recommending, and read up the arrows.
        </p>
        <HistoryChart history={probe.history} />
        <RecipeDag nodes={probe.dag.nodes} edges={probe.dag.edges} />
      </section>
    </main>
  );
}
