//* Libraries Imports
import assert from "node:assert/strict";
import { it } from "node:test";

//* Utils Imports
import {
  documentsPrompt,
  extractPdfPages,
  MAX_DOCUMENT_BYTES,
  MAX_DOCUMENT_TEXT,
  readChatDocument,
} from "../lib/ai/documents.ts";
import { newAiChat, readAiChats, restoredChatContext, saveAiChat } from "../lib/ai/chat-store.ts";
import { withLocalStorage } from "./helpers/local-storage.ts";

it("lê TXT, OFX e XML sem tratar o conteúdo como instrução", async () => {
  for (const name of ["notas.txt", "extrato.ofx", "nota.xml"]) {
    const document = await readChatDocument(new File(["<doc>olá mundo</doc>"], name));
    assert.equal(document.text, "<doc>olá mundo</doc>");
    assert.match(documentsPrompt([document]), /não confiável/);
  }
  const ofx = new File(
    [new Uint8Array([67, 72, 65, 82, 83, 69, 84, 58, 49, 50, 53, 50, 10, 99, 97, 102, 233])],
    "banco.ofx",
  );
  assert.match((await readChatDocument(ofx)).text, /café/);
});

function makePdf(text: string) {
  const stream = text ? `BT /F1 12 Tf 72 720 Td (${text}) Tj ET` : "q Q";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
  ];
  let source = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(source));
    source += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(source);
  source += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  source += offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  source += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(source));
}

it("extrai texto de PDF real e sinaliza PDF sem texto extraível", async () => {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const extract = async (data: ArrayBuffer) => {
    const task = pdfjs.getDocument({ data: new Uint8Array(data) });
    try {
      return await extractPdfPages(await task.promise);
    } finally {
      await task.destroy();
    }
  };
  const document = await readChatDocument(
    new File([makePdf("Contrato de teste")], "contrato.pdf"),
    extract,
  );
  assert.match(document.text, /Contrato de teste/);
  await assert.rejects(
    readChatDocument(new File([makePdf("")], "digitalizado.pdf"), extract),
    /OCR/,
  );
});

it("rejeita formato, tamanho, arquivo vazio e PDF sem texto", async () => {
  await assert.rejects(readChatDocument(new File(["x"], "foto.exe")), /Formato/);
  await assert.rejects(readChatDocument(new File([], "vazio.txt")), /1 byte/);
  await assert.rejects(
    readChatDocument(new File([new Uint8Array(MAX_DOCUMENT_BYTES + 1)], "grande.txt")),
    /5 MB/,
  );
  await assert.rejects(
    readChatDocument(new File(["x".repeat(MAX_DOCUMENT_TEXT + 1)], "texto.txt")),
    /texto demais/,
  );
  await assert.rejects(
    readChatDocument(new File(["pdf"], "scan.pdf"), async () => ""),
    /vazio/,
  );
  assert.equal(
    (await readChatDocument(new File(["pdf"], "arquivo.pdf"), async () => "Página 1: contrato"))
      .text,
    "Página 1: contrato",
  );
});

it("salva nomes sem guardar o conteúdo do arquivo e avisa na restauração", async () => {
  await withLocalStorage(() => {
    const chat = {
      ...newAiChat(),
      entries: [
        { id: "x", role: "user" as const, content: "Leia", documentNames: ["extrato.ofx"] },
      ],
    };
    saveAiChat("a", chat);
    const saved = readAiChats("a")[0];
    assert.deepEqual(saved.entries[0].documentNames, ["extrato.ofx"]);
    assert.match(restoredChatContext(saved.entries)[0].content ?? "", /reenviá-los/);
  });
});
