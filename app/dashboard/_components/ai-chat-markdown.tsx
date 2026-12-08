//* Components Imports
import { ChatDataTable } from "./chat-data-table";

//* Types Imports
import type { ReactNode } from "react";

function inline(text: string) {
  const parts = text.split(
    /(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/g,
  );
  return parts.map((part, index) => {
    if (index % 2 === 0) return part;
    if (part.startsWith("`"))
      return (
        <code key={index} className="rounded bg-muted px-1 font-mono text-[0.9em]">
          {part.slice(1, -1)}
        </code>
      );
    if (part.startsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("*")) return <em key={index}>{part.slice(1, -1)}</em>;
    const link = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(part);
    return link ? (
      <a
        key={index}
        href={link[2]}
        target="_blank"
        rel="noreferrer noopener"
        className="underline underline-offset-2"
      >
        {link[1]}
      </a>
    ) : (
      part
    );
  });
}

const heading = /^(#{1,6})\s+(.+)$/;
const listItem = /^\s*(?:([-+*])|(\d+)\.)\s+(.*)$/;
const tableRule = /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/;
const cells = (line: string) =>
  line
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((cell) => cell.trim());

export function AiChatMarkdown({ content }: { content: string }) {
  const lines = content.replace(/\r\n?/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  for (let line = 0; line < lines.length; ) {
    const start = line;
    const current = lines[line++];
    if (!current.trim()) continue;

    if (current.startsWith("```")) {
      const code: string[] = [];
      while (line < lines.length && !lines[line].startsWith("```")) code.push(lines[line++]);
      if (line < lines.length) line++;
      blocks.push(
        <pre key={start} className="overflow-x-auto rounded-lg border bg-muted p-3 text-xs">
          <code>{code.join("\n")}</code>
        </pre>,
      );
      continue;
    }

    const title = heading.exec(current);
    if (title) {
      const Tag = title[1].length === 1 ? "h2" : title[1].length === 2 ? "h3" : "h4";
      blocks.push(
        <Tag key={start} className="font-semibold leading-tight">
          {inline(title[2])}
        </Tag>,
      );
      continue;
    }

    if (current.includes("|") && tableRule.test(lines[line] ?? "")) {
      const columns = cells(current);
      const rows: string[][] = [];
      line++;
      while (line < lines.length && lines[line].includes("|")) {
        const row = cells(lines[line++]);
        rows.push(columns.map((_, index) => row[index] ?? ""));
      }
      blocks.push(<ChatDataTable key={start} columns={columns} rows={rows} />);
      continue;
    }

    const first = listItem.exec(current);
    if (first) {
      const items = [first[3]];
      const ordered = Boolean(first[2]);
      for (
        let next = listItem.exec(lines[line] ?? "");
        next && Boolean(next[2]) === ordered;
        next = listItem.exec(lines[line] ?? "")
      ) {
        items.push(next[3]);
        line++;
      }
      const children = items.map((item, index) => <li key={index}>{inline(item)}</li>);
      blocks.push(
        ordered ? (
          <ol key={start} start={Number(first[2])} className="list-decimal space-y-1 pl-6">
            {children}
          </ol>
        ) : (
          <ul key={start} className="list-disc space-y-1 pl-6">
            {children}
          </ul>
        ),
      );
      continue;
    }

    if (current.startsWith("> ")) {
      const quote = [current.slice(2)];
      while (lines[line]?.startsWith("> ")) quote.push(lines[line++].slice(2));
      blocks.push(
        <blockquote
          key={start}
          className="whitespace-pre-wrap border-l-2 pl-3 text-muted-foreground"
        >
          {inline(quote.join("\n"))}
        </blockquote>,
      );
      continue;
    }

    const paragraph = [current];
    while (
      lines[line]?.trim() &&
      !lines[line].startsWith("```") &&
      !lines[line].startsWith("> ") &&
      !heading.test(lines[line]) &&
      !listItem.test(lines[line]) &&
      !(lines[line].includes("|") && tableRule.test(lines[line + 1] ?? ""))
    )
      paragraph.push(lines[line++]);
    blocks.push(
      <p key={start} className="whitespace-pre-wrap">
        {inline(paragraph.join("\n"))}
      </p>,
    );
  }
  return <div className="space-y-3 text-sm leading-6 [overflow-wrap:anywhere]">{blocks}</div>;
}
