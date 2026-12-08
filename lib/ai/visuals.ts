//* Libraries Imports
import { z } from "zod";

const text = (limit: number) => z.string().trim().min(1).max(limit);

const chartSchema = z.object({
  title: text(120),
  kind: z.enum(["bar", "line", "pie"]),
  unit: z.string().trim().max(24),
  points: z
    .array(z.object({ label: text(80), value: z.number() }))
    .min(1)
    .max(24),
});

const tableSchema = z.object({
  title: text(120),
  columns: z.array(text(60)).min(1).max(8),
  rows: z
    .array(z.array(z.string().max(160)).min(1).max(8))
    .min(1)
    .max(30),
});

export const chatVisualSchema = z.discriminatedUnion("type", [
  chartSchema.extend({ type: z.literal("chart") }),
  tableSchema.extend({ type: z.literal("table") }),
]);

export type ChatVisual = z.infer<typeof chatVisualSchema>;

function toolSchema(schema: z.ZodType) {
  const parameters = z.toJSONSchema(schema, { target: "draft-7" });
  delete parameters.$schema;
  return parameters;
}

export const VISUAL_TOOLS = [
  {
    name: "render_chart",
    description:
      "Exibe um gráfico na conversa a partir dos dados consultados. Use bar para categorias, line para séries temporais e pie para proporções com valores não negativos.",
    inputSchema: toolSchema(chartSchema),
  },
  {
    name: "render_table",
    description:
      "Exibe uma tabela na conversa. Cada linha deve ter uma célula de texto por coluna.",
    inputSchema: toolSchema(tableSchema),
  },
];

export function parseChatVisual(name: string, input: unknown): ChatVisual | null {
  if (name === "render_chart") {
    const parsed = chartSchema.safeParse(input);
    if (!parsed.success) return null;
    const chart = parsed.data;
    if (
      chart.kind === "pie" &&
      (chart.points.some(({ value }) => value < 0) || !chart.points.some(({ value }) => value > 0))
    )
      return null;
    return { type: "chart", ...chart };
  }
  if (name === "render_table") {
    const parsed = tableSchema.safeParse(input);
    if (
      !parsed.success ||
      parsed.data.rows.some((row) => row.length !== parsed.data.columns.length)
    )
      return null;
    return { type: "table", ...parsed.data };
  }
  return null;
}

export function chatVisualToMarkdown(visual: ChatVisual) {
  const rows =
    visual.type === "chart"
      ? visual.points.map(({ label, value }) => [label, String(value)])
      : visual.rows;
  const columns =
    visual.type === "chart"
      ? ["Categoria", visual.unit ? `Valor (${visual.unit})` : "Valor"]
      : visual.columns;
  const escape = (value: string) =>
    value.replace(/[\\|<>&]/g, (character) => `\\${character}`).replace(/\s*\r?\n\s*/g, " ");
  const row = (values: string[]) => `| ${values.map(escape).join(" | ")} |`;
  return [
    `## ${escape(visual.title)}`,
    "",
    row(columns),
    row(columns.map(() => "---")),
    ...rows.map(row),
  ].join("\n");
}
