"use client";

//* Components Imports
import Chart from "@/components/ui/chart";

import { ChatDataTable } from "./chat-data-table";

//* Libraries Imports
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  Pie,
  PieChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
//* Types Imports
import type { ChatVisual } from "@/lib/ai/visuals";

//* Utils Imports
import { CHART_COLORS } from "@/lib/financeiro/chart-colors";
import { cn } from "@/lib/utils";

export function AiChatVisual({
  visual,
  openLayout = false,
}: {
  visual: ChatVisual;
  openLayout?: boolean;
}) {
  if (visual.type === "table") {
    return (
      <figure className="min-w-0 space-y-2">
        <figcaption className="text-sm font-semibold">{visual.title}</figcaption>
        <ChatDataTable columns={visual.columns} rows={visual.rows} />
      </figure>
    );
  }

  const { kind, points, title, unit } = visual;
  const format = new Intl.NumberFormat(
    "pt-BR",
    unit === "BRL" ? { style: "currency", currency: "BRL" } : {},
  );
  const formatValue = (value: number) =>
    `${format.format(value)}${unit && unit !== "BRL" ? ` ${unit}` : ""}`;
  const tooltip = (
    <Tooltip
      formatter={(value) => (typeof value === "number" ? formatValue(value) : value)}
      contentStyle={{
        background: "var(--card)",
        color: "var(--card-foreground)",
        border: "1px solid var(--border)",
        borderRadius: 8,
      }}
      itemStyle={{ color: "var(--card-foreground)" }}
      labelStyle={{ color: "var(--card-foreground)" }}
    />
  );
  const axes = (
    <>
      <CartesianGrid stroke="var(--border)" vertical={false} />
      <XAxis dataKey="label" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
      <YAxis width={64} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
      {tooltip}
    </>
  );
  const colors = ["var(--color-value)", "var(--color-accent1)", "var(--color-accent2)"];
  const piePoints = points.map((point, index) => ({
    ...point,
    fill: colors[index % colors.length],
  }));

  return (
    <figure className={cn("min-w-0 space-y-3", !openLayout && "rounded-xl border bg-card p-3")}>
      <figcaption className="text-sm font-semibold">
        {title}
        {unit && <span className="ml-2 text-xs font-normal text-muted-foreground">{unit}</span>}
      </figcaption>
      <Chart.ChartContainerRoot
        className="h-60 w-full min-w-0"
        config={{
          value: { theme: CHART_COLORS.neutro },
          accent1: { theme: CHART_COLORS.receitas },
          accent2: { theme: CHART_COLORS.despesas },
        }}
      >
        {kind === "pie" ? (
          <PieChart>
            <Pie
              data={piePoints}
              dataKey="value"
              nameKey="label"
              outerRadius="85%"
              label
              isAnimationActive={!openLayout}
            />
            {tooltip}
          </PieChart>
        ) : kind === "line" ? (
          <LineChart data={points}>
            {axes}
            <Line
              name={unit || "Valor"}
              dataKey="value"
              stroke="var(--color-value)"
              strokeWidth={2}
              isAnimationActive={!openLayout}
            />
          </LineChart>
        ) : (
          <BarChart data={points}>
            {axes}
            <Bar
              name={unit || "Valor"}
              dataKey="value"
              fill="var(--color-value)"
              radius={[4, 4, 0, 0]}
              isAnimationActive={!openLayout}
            />
          </BarChart>
        )}
      </Chart.ChartContainerRoot>
      <details className="space-y-2 text-sm">
        <summary className="cursor-pointer text-muted-foreground">Ver dados do gráfico</summary>
        <ChatDataTable
          columns={["Categoria", "Valor"]}
          rows={points.map((point) => [point.label, formatValue(point.value)])}
        />
      </details>
    </figure>
  );
}
