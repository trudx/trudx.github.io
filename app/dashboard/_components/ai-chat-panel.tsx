"use client";

//* Components Imports
import Button from "@/components/ui/button";
import Popover from "@/components/ui/popover";
import Select from "@/components/ui/select";
import Textarea from "@/components/ui/textarea";
import { AiChatMessage } from "./ai-chat-message";
import { AiDictationStatus } from "./ai-dictation-status";
import { AiHistoryMore } from "./ai-history-more";
import { AiHistoryItem } from "./ai-history-item";
import { AiBalance } from "./ai-balance";
import { BrowserLogsDialog } from "@/components/browser-logs-dialog";

//* Libraries Imports
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Dialog } from "@base-ui/react/dialog";
import {
  ArrowUp,
  Bot,
  ChevronDown,
  History,
  Globe,
  Maximize2,
  Mic,
  MicOff,
  FileText,
  Paperclip,
  MessageCircle,
  Plus,
  Send,
  Settings2,
  Square,
  Trash2,
  X,
} from "lucide-react";

//* Hooks Imports
import { useAiSettings } from "@/hooks/use-ai-settings";
import { useAiChat } from "@/hooks/use-ai-chat";
import { useSpeechInput } from "@/hooks/use-speech-input";

//* Types Imports
import type { ClipboardEvent, FormEvent } from "react";
import type { AiProviderId, AiReasoningEffort } from "@/lib/ai/types";
import type { ChatDocument } from "@/lib/ai/documents";

//* Utils Imports
import { supportsWebSearch } from "@/lib/ai/web-search";
import { AI_PROVIDERS, modelAcceptsImages, modelName, switchAiProvider } from "@/lib/ai/models";
import {
  ACCEPTED_IMAGE_TYPES,
  MAX_CHAT_IMAGES,
  imageFileToDataUrl,
  imageUnsupportedMessage,
} from "@/lib/ai/images";
import {
  ACCEPTED_DOCUMENT_TYPES,
  MAX_CHAT_DOCUMENTS,
  MAX_DOCUMENT_TEXT,
  readChatDocument,
} from "@/lib/ai/documents";

const SUGGESTIONS = [
  "Quais tarefas vencem nesta semana?",
  "Analise minhas despesas deste mês",
  "Me ajude a organizar minha agenda",
];

export function AiChatPanel({ expanded = false }: { expanded?: boolean }) {
  const { settings, userId, saveSettings, chatHistory } = useAiSettings();
  const {
    entries,
    isRunning,
    send,
    stop,
    clearConversation,
    deleteConversation,
    togglePinned,
    newConversation,
    openConversation,
    savedChats,
    chatId,
    storageError,
  } = useAiChat();
  const [open, setOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [input, setInput] = useState("");
  const [webSearch, setWebSearch] = useState(false);
  const speech = useSpeechInput(
    (text) =>
      setInput((current) =>
        `${current}${current && !/\s$/.test(current) ? " " : ""}${text}`.slice(0, 12000),
      ),
    setNoticeFromSpeech,
  );
  function setNoticeFromSpeech(message: string) {
    setNotice(message);
  }
  const [images, setImages] = useState<string[]>([]);
  const [documents, setDocuments] = useState<ChatDocument[]>([]);
  const [processingFiles, setProcessingFiles] = useState(false);
  const [reasoning, setReasoning] = useState<AiReasoningEffort>(() => {
    try {
      const saved = userId && localStorage.getItem(`trudx:ai-reasoning:${userId}`);
      return saved === "high" || saved === "max" ? saved : "low";
    } catch {
      return "low";
    }
  });
  const [notice, setNotice] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const messages = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const ready = Boolean(userId && settings.token.trim() && settings.model.trim());
  const acceptsImages = modelAcceptsImages(settings);
  const provider = AI_PROVIDERS[settings.provider];
  const models = provider.models.some((model) => model.id === settings.model)
    ? provider.models
    : [...provider.models, { id: settings.model, name: settings.model, vision: false }];

  useEffect(() => {
    if (open || expanded) {
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      messages.current?.scrollTo({
        top: messages.current.scrollHeight,
        behavior: reducedMotion ? "instant" : "smooth",
      });
    }
  }, [entries, expanded, open]);

  async function addFiles(files: File[]) {
    if (!files.length || processingFiles) return;
    const imageFiles = files.filter((file) => file.type.startsWith("image/"));
    const documentFiles = files.filter((file) => !file.type.startsWith("image/"));
    if (imageFiles.length && acceptsImages === false) {
      setNotice(imageUnsupportedMessage(modelName(settings)));
      return;
    }
    if (images.length + imageFiles.length > MAX_CHAT_IMAGES) {
      setNotice(`Envie no máximo ${MAX_CHAT_IMAGES} imagens por mensagem.`);
      return;
    }
    if (documents.length + documentFiles.length > MAX_CHAT_DOCUMENTS) {
      setNotice(`Envie no máximo ${MAX_CHAT_DOCUMENTS} documentos por mensagem.`);
      return;
    }
    setProcessingFiles(true);
    try {
      const [addedImages, addedDocuments] = await Promise.all([
        Promise.all(imageFiles.map(imageFileToDataUrl)),
        Promise.all(documentFiles.map((file) => readChatDocument(file))),
      ]);
      if (
        [...documents, ...addedDocuments].reduce((sum, item) => sum + item.text.length, 0) >
        MAX_DOCUMENT_TEXT
      )
        throw new Error("Os documentos juntos têm texto demais. Divida o envio.");
      setImages((current) => [...current, ...addedImages]);
      setDocuments((current) => [...current, ...addedDocuments]);
      setNotice(null);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Não foi possível anexar o arquivo.");
    } finally {
      setProcessingFiles(false);
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const files = Array.from(event.clipboardData.files).filter((file) =>
      file.type.startsWith("image/"),
    );
    // Texto copiado do Office/planilhas também traz uma imagem; nesse caso cola só o texto.
    if (!files.length || event.clipboardData.getData("text/plain")) return;
    event.preventDefault();
    void addFiles(files);
  }

  async function changeModel(next: Parameters<typeof saveSettings>[0]) {
    if (isRunning || processingFiles) return;
    try {
      await saveSettings(next);
      setNotice(null);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Não foi possível trocar o modelo.");
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !ready ||
      isRunning ||
      processingFiles ||
      (!input.trim() && !images.length && !documents.length)
    )
      return;
    if (images.length && acceptsImages === false) {
      setNotice(imageUnsupportedMessage(modelName(settings)));
      return;
    }
    if (speech.listening) {
      speech.stop();
      return;
    }
    const content = input;
    const attached = images;
    const attachedDocuments = documents;
    setInput("");
    setImages([]);
    setDocuments([]);
    setNotice(null);
    const accepted = await send(
      content,
      attached,
      attachedDocuments,
      reasoning,
      webSearch && supportsWebSearch(settings.provider),
    );
    if (accepted) setWebSearch(false);
    if (!accepted) {
      setInput(content);
      setImages(attached);
      setDocuments(attachedDocuments);
    }
    composer.current?.focus();
  }

  const modelControls = (
    <div
      className={
        expanded ? "grid grid-cols-2 gap-2" : "grid shrink-0 grid-cols-2 gap-2 border-b px-4 py-2"
      }
    >
      <Select.SelectRoot
        value={settings.provider}
        disabled={isRunning || processingFiles}
        onValueChange={(value) => {
          if (!value || value === settings.provider || !Object.hasOwn(AI_PROVIDERS, value)) return;
          void changeModel(switchAiProvider(settings, value as AiProviderId));
        }}
      >
        <Select.SelectTrigger
          size="sm"
          aria-label="Provedor da IA"
          className="w-full min-w-0 text-xs"
        >
          <Select.SelectValue>{provider.name}</Select.SelectValue>
        </Select.SelectTrigger>
        <Select.SelectContent>
          {Object.entries(AI_PROVIDERS).map(([id, option]) => {
            const hasToken = Boolean(settings.tokens[id as AiProviderId]);
            return (
              <Select.SelectItem key={id} value={id} disabled={!hasToken}>
                {option.name}
                {hasToken ? "" : " · sem token"}
              </Select.SelectItem>
            );
          })}
        </Select.SelectContent>
      </Select.SelectRoot>
      <Select.SelectRoot
        value={settings.model}
        disabled={isRunning || processingFiles || !settings.token}
        onValueChange={(value) => {
          if (!value || value === settings.model) return;
          void changeModel({ ...settings, model: value });
        }}
      >
        <Select.SelectTrigger
          size="sm"
          aria-label="Modelo da IA"
          className="w-full min-w-0 text-xs"
        >
          <Select.SelectValue>{modelName(settings)}</Select.SelectValue>
        </Select.SelectTrigger>
        <Select.SelectContent>
          {models.map((model) => (
            <Select.SelectItem key={model.id} value={model.id}>
              {model.name}
              {model.vision ? " · imagem" : ""}
            </Select.SelectItem>
          ))}
        </Select.SelectContent>
      </Select.SelectRoot>
      {settings.provider === "venice" &&
        settings.model === "deepseek-v4-1-flash-1017-uncensored" && (
          <label className="col-span-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">
            Raciocínio
            <select
              value={reasoning}
              disabled={isRunning || processingFiles}
              className="rounded-md border bg-background px-2 py-1 text-foreground"
              onChange={(event) => {
                const value = event.target.value as AiReasoningEffort;
                if (!["low", "high", "max"].includes(value)) return;
                setReasoning(value);
                try {
                  if (userId) localStorage.setItem(`trudx:ai-reasoning:${userId}`, value);
                } catch {
                  /* Preferência só nesta sessão. */
                }
              }}
            >
              <option value="low">Econômico</option>
              <option value="high">Alto</option>
              <option value="max">Máximo</option>
            </select>
          </label>
        )}
    </div>
  );

  const toolbar = expanded ? (
    <header className="flex shrink-0 items-center justify-between gap-2 px-1 pt-1 pb-1 sm:px-2 sm:pt-2">
      <h1 className="sr-only">Assistente Trudx</h1>
      <Popover.PopoverRoot>
        <Popover.PopoverTrigger
          render={
            <Button
              variant="ghost"
              className="h-10 max-w-[75%] justify-start gap-2 rounded-full px-3"
            >
              <span className="min-w-0 text-left">
                <span className="block truncate text-sm font-semibold">Assistente Trudx</span>
                {ready && (
                  <span className="block truncate text-[0.65rem] text-muted-foreground">
                    {modelName(settings)}
                  </span>
                )}
              </span>
              <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            </Button>
          }
        />
        <Popover.PopoverContent align="start" className="max-w-[calc(100vw-2rem)] rounded-xl p-3">
          <Popover.PopoverTitle>Modelo e configurações</Popover.PopoverTitle>
          {modelControls}
          <div className="flex items-center justify-between">
            <Button
              variant="ghost"
              size="sm"
              render={<Link href="/dashboard/settings#assistente-ia" />}
            >
              <Settings2 className="size-3.5" /> Configurar IA
            </Button>
            <BrowserLogsDialog compact />
          </div>
        </Popover.PopoverContent>
      </Popover.PopoverRoot>

      <div className="flex items-center">
        <AiBalance key={settings.provider} settings={settings} />
        <Popover.PopoverRoot open={historyOpen} onOpenChange={setHistoryOpen}>
          <Popover.PopoverTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                className="rounded-full text-muted-foreground"
                aria-label="Histórico de conversas"
                title="Histórico de conversas"
              >
                <History className="size-[1.05rem]" aria-hidden="true" />
              </Button>
            }
          />
          <Popover.PopoverContent
            align="end"
            className="max-h-[70dvh] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl p-2"
          >
            <Popover.PopoverTitle className="px-2 pt-1 text-xs text-muted-foreground">
              Conversas
            </Popover.PopoverTitle>
            <Button
              variant="ghost"
              size="sm"
              disabled={isRunning || processingFiles}
              className="justify-start"
              onClick={() => {
                newConversation();
                setHistoryOpen(false);
              }}
            >
              <Plus className="size-4" /> Nova conversa
            </Button>
            {savedChats.length ? (
              <ul className="space-y-0.5">
                {savedChats.map((chat) => (
                  <li key={chat.id}>
                    <AiHistoryItem
                      chat={chat}
                      active={chat.id === chatId}
                      disabled={isRunning || processingFiles}
                      onOpen={() => {
                        openConversation(chat.id);
                        setHistoryOpen(false);
                      }}
                      onTogglePinned={() => void togglePinned(chat.id)}
                      onDelete={() => void deleteConversation(chat.id)}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              !chatHistory.isLoading &&
              !chatHistory.error && (
                <p className="px-2 text-xs text-muted-foreground">Nenhuma conversa salva.</p>
              )
            )}
            <AiHistoryMore {...chatHistory} />
            {entries.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                disabled={isRunning || processingFiles}
                className="justify-start text-muted-foreground"
                onClick={() => {
                  clearConversation();
                  setHistoryOpen(false);
                }}
              >
                <Trash2 className="size-3.5" /> Excluir conversa atual
              </Button>
            )}
          </Popover.PopoverContent>
        </Popover.PopoverRoot>
      </div>
    </header>
  ) : (
    <>
      <div className="flex shrink-0 items-center gap-3 border-b bg-card px-4 py-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border bg-muted">
          <Bot className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <Dialog.Title className="text-sm font-semibold">Assistente Trudx</Dialog.Title>
          <p className="truncate text-xs text-muted-foreground">
            {ready ? modelName(settings) : "Conecte seu modelo para começar"}
          </p>
        </div>
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          disabled={isRunning || processingFiles}
          onClick={newConversation}
          aria-label="Nova conversa"
        >
          <Plus className="size-4" />
        </Button>
        <BrowserLogsDialog compact />
        <AiBalance key={settings.provider} settings={settings} />
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          disabled={isRunning || processingFiles || !entries.length}
          onClick={clearConversation}
          aria-label="Excluir conversa salva"
        >
          <Trash2 className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          render={<Link href="/dashboard/settings#assistente-ia" onClick={() => setOpen(false)} />}
          aria-label="Configurar assistente"
        >
          <Settings2 className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Abrir página do assistente"
          render={<Link href="/dashboard/assistant" onClick={() => setOpen(false)} />}
        >
          <Maximize2 className="size-4" />
        </Button>
        <Dialog.Close
          render={<Button type="button" variant="ghost" size="icon-sm" aria-label="Fechar chat" />}
        >
          <X className="size-4" />
        </Dialog.Close>
      </div>
      <div className="flex shrink-0 items-center gap-2 border-b px-4 py-2">
        <History className="size-3.5 text-muted-foreground" />
        <Popover.PopoverRoot open={historyOpen} onOpenChange={setHistoryOpen}>
          <Popover.PopoverTrigger
            render={
              <Button
                variant="outline"
                size="sm"
                disabled={isRunning || processingFiles}
                className="min-w-0 flex-1 justify-start"
                aria-label="Abrir conversa"
              >
                <span className="truncate">
                  {savedChats.find((chat) => chat.id === chatId)?.title ?? "Nova conversa"}
                </span>
              </Button>
            }
          />
          <Popover.PopoverContent
            align="start"
            className="max-h-[50dvh] w-72 max-w-[calc(100vw-2rem)] overflow-y-auto p-2"
          >
            <Popover.PopoverTitle className="px-2 text-xs text-muted-foreground">
              Conversas
            </Popover.PopoverTitle>
            {savedChats.map((chat) => (
              <AiHistoryItem
                key={chat.id}
                chat={chat}
                active={chat.id === chatId}
                disabled={isRunning || processingFiles}
                onOpen={() => {
                  openConversation(chat.id);
                  setHistoryOpen(false);
                }}
                onTogglePinned={() => void togglePinned(chat.id)}
                onDelete={() => void deleteConversation(chat.id)}
              />
            ))}
            {!savedChats.length && !chatHistory.isLoading && !chatHistory.error && (
              <p className="px-2 text-xs text-muted-foreground">Nenhuma conversa salva.</p>
            )}
            <AiHistoryMore {...chatHistory} />
          </Popover.PopoverContent>
        </Popover.PopoverRoot>
      </div>
      {userId && modelControls}
    </>
  );

  const empty = entries.length === 0;
  const content = (
    <>
      {toolbar}
      {storageError && (
        <p role="alert" className="px-4 py-2 text-xs text-destructive">
          {storageError}
        </p>
      )}
      <div
        className={
          expanded
            ? `flex min-h-0 flex-1 flex-col ${empty ? "justify-center pb-[clamp(1rem,12vh,8rem)]" : ""}`
            : "contents"
        }
      >
        <div
          className={
            expanded
              ? `min-h-0 overflow-y-auto overscroll-contain px-2 sm:px-6 ${empty ? "" : "flex-1 pt-8 pb-5"}`
              : "min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-4"
          }
          ref={messages}
          role="log"
          aria-live="polite"
          aria-relevant="additions text"
          aria-label="Conversa com o assistente"
        >
          <div
            className={expanded ? "mx-auto flex w-full max-w-[46rem] flex-col gap-8" : "space-y-5"}
          >
            {empty && (
              <div
                className={
                  expanded
                    ? "space-y-5 py-6 text-center"
                    : "flex min-h-full flex-1 flex-col justify-center gap-5 py-6"
                }
              >
                <div>
                  <p
                    className={
                      expanded
                        ? "font-display text-2xl font-semibold tracking-tight sm:text-[2rem]"
                        : "text-lg font-semibold tracking-tight"
                    }
                  >
                    Como posso ajudar?
                  </p>
                  {!expanded && (
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">
                      Posso organizar tarefas, ajustar sua agenda e analisar suas finanças com os
                      dados do app.
                    </p>
                  )}
                </div>
                {ready ? (
                  <div
                    className={
                      expanded
                        ? "mx-auto flex max-w-xl flex-wrap justify-center gap-1.5"
                        : "space-y-2"
                    }
                  >
                    {(expanded
                      ? [...SUGGESTIONS, "Faça um gráfico das minhas despesas por categoria"]
                      : SUGGESTIONS
                    ).map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        className={
                          expanded
                            ? "rounded-full bg-muted/55 px-3 py-2 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                            : "block w-full rounded-xl border px-3 py-3 text-left text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                        }
                        onClick={() => {
                          setInput(suggestion);
                          composer.current?.focus();
                        }}
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div
                    className={
                      expanded ? "space-y-3" : "space-y-3 rounded-xl border bg-muted/40 p-4"
                    }
                  >
                    <p className="text-sm leading-6 text-muted-foreground">
                      Escolha o provedor e o modelo e salve seu token nas configurações.
                    </p>
                    <Button
                      render={
                        <Link
                          href="/dashboard/settings#assistente-ia"
                          onClick={() => setOpen(false)}
                        />
                      }
                    >
                      Configurar IA
                    </Button>
                  </div>
                )}
              </div>
            )}
            {entries.map((entry, index) => (
              <AiChatMessage
                key={entry.id}
                entry={entry}
                expanded={expanded}
                pending={isRunning && index === entries.length - 1 && entry.role === "assistant"}
              />
            ))}
            {!empty && <div ref={bottom} />}
          </div>
        </div>
        <form
          className={
            expanded
              ? "mx-auto w-full max-w-[46rem] shrink-0 space-y-2 px-1 pt-2 pb-3 sm:px-2"
              : "mx-auto w-full max-w-4xl shrink-0 space-y-2 border-t bg-card p-3"
          }
          onSubmit={handleSubmit}
        >
          <label htmlFor="ai-chat-input" className="sr-only">
            Mensagem para o assistente
          </label>
          {webSearch && supportsWebSearch(settings.provider) && (
            <p className="text-xs text-muted-foreground">
              A busca pode gerar cobrança adicional e enviar a consulta ao serviço de pesquisa.
            </p>
          )}
          {notice && (
            <p role="alert" className="text-xs leading-5 text-destructive">
              {notice}
            </p>
          )}
          {speech.state !== "idle" && (
            <AiDictationStatus state={speech.state} interim={speech.interim} onStop={speech.stop} />
          )}
          {Boolean(documents.length) && (
            <div className="space-y-1">
              {documents.map((document, index) => (
                <div
                  key={`${document.name}-${index}`}
                  className="flex items-center gap-2 rounded-md border px-2 py-1 text-xs"
                >
                  <FileText className="size-4 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{document.name}</span>
                  <span className="shrink-0 text-muted-foreground">
                    {document.text.length.toLocaleString("pt-BR")} caracteres
                  </span>
                  <button
                    type="button"
                    aria-label={`Remover ${document.name}`}
                    onClick={() =>
                      setDocuments((current) => current.filter((_, position) => position !== index))
                    }
                  >
                    <X className="size-4" />
                  </button>
                </div>
              ))}
              <p className="text-xs text-muted-foreground">
                O texto será enviado ao provedor. Ao recarregar, anexe novamente se precisar dele.
              </p>
            </div>
          )}
          {processingFiles && (
            <p role="status" className="text-xs text-muted-foreground">
              Lendo arquivos…
            </p>
          )}
          {Boolean(images.length) && (
            <div className="flex flex-wrap gap-1.5">
              {images.map((url, index) => (
                <div key={index} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element -- data URL local, sem otimização do Next. */}
                  <img
                    src={url}
                    alt={`Imagem anexada ${index + 1}`}
                    className="size-14 rounded-md border object-cover"
                  />
                  <button
                    type="button"
                    aria-label={`Remover imagem ${index + 1}`}
                    className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full border bg-background text-foreground shadow-sm"
                    onClick={() =>
                      setImages((current) => current.filter((_, position) => position !== index))
                    }
                  >
                    <X className="size-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
          <input
            ref={fileInput}
            type="file"
            accept={`${ACCEPTED_IMAGE_TYPES},${ACCEPTED_DOCUMENT_TYPES}`}
            multiple
            hidden
            onChange={(event) => {
              void addFiles(Array.from(event.target.files ?? []));
              event.target.value = "";
            }}
          />
          <div
            className={
              expanded
                ? "flex items-end gap-1 rounded-[1.65rem] bg-card p-2 shadow-sm focus-within:ring-1 focus-within:ring-ring/30"
                : "flex items-end gap-2"
            }
          >
            <Button
              type="button"
              size="icon"
              variant="ghost"
              disabled={!ready || isRunning || processingFiles}
              onClick={() => fileInput.current?.click()}
              className={expanded ? "shrink-0 rounded-full" : undefined}
              aria-label="Anexar arquivos"
              title="Anexar imagem ou até 4 documentos PDF, TXT, OFX ou XML de até 5 MB cada"
            >
              <Paperclip className="size-4" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant={webSearch && supportsWebSearch(settings.provider) ? "outline" : "ghost"}
              disabled={!ready || isRunning || !supportsWebSearch(settings.provider)}
              onClick={() => setWebSearch((current) => !current)}
              aria-label="Buscar na web"
              aria-pressed={webSearch && supportsWebSearch(settings.provider)}
              title={
                supportsWebSearch(settings.provider)
                  ? "Buscar na web (pode gerar cobrança)"
                  : "Busca indisponível para este provedor"
              }
            >
              <Globe className="size-4" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              disabled={!ready || isRunning || speech.listening}
              onClick={() => {
                setNotice(null);
                speech.toggle();
              }}
              aria-label={speech.listening ? "Parar ditado" : "Ditar mensagem"}
              title={speech.supported ? "Ditar mensagem" : "Ditado indisponível neste navegador"}
            >
              {speech.listening ? <MicOff className="size-4" /> : <Mic className="size-4" />}
            </Button>
            <Textarea
              ref={composer}
              id="ai-chat-input"
              placeholder={
                ready ? "Peça algo ao seu assistente..." : "Configure a IA para conversar"
              }
              disabled={!ready}
              value={input}
              maxLength={12000}
              rows={expanded ? 1 : 2}
              className={
                expanded
                  ? "min-h-10 max-h-36 resize-none border-0 bg-transparent px-1.5 py-2 text-base focus-visible:ring-0 dark:bg-transparent"
                  : "max-h-36 min-h-18 resize-y bg-background text-sm"
              }
              onChange={(event) => setInput(event.target.value)}
              onPaste={handlePaste}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  if (!isRunning) event.currentTarget.form?.requestSubmit();
                }
              }}
            />
            {isRunning ? (
              <Button
                type="button"
                size="icon"
                variant="outline"
                onClick={stop}
                className={expanded ? "shrink-0 rounded-full" : undefined}
                aria-label="Interromper execução"
              >
                <Square className="size-4" />
              </Button>
            ) : (
              <Button
                type="submit"
                size="icon"
                disabled={
                  !ready ||
                  speech.listening ||
                  processingFiles ||
                  (!input.trim() && !images.length && !documents.length)
                }
                className={expanded ? "shrink-0 rounded-full" : undefined}
                aria-label="Enviar mensagem"
              >
                {expanded ? <ArrowUp className="size-4" /> : <Send className="size-4" />}
              </Button>
            )}
          </div>
          <p
            className={
              expanded
                ? "text-center text-[0.65rem] text-muted-foreground"
                : "text-[0.65rem] leading-4 text-muted-foreground"
            }
          >
            {expanded
              ? "Mensagens e consultas são enviadas ao provedor."
              : "A IA pode alterar seus dados quando você pedir. Mensagens e consultas são enviadas ao provedor."}
          </p>
        </form>
      </div>
    </>
  );

  if (expanded) {
    return (
      <section className="flex h-[calc(100dvh-6.5rem)] min-h-0 overflow-hidden sm:h-[calc(100dvh-7rem)] lg:h-dvh">
        <aside
          aria-label="Histórico de conversas"
          className="hidden w-60 shrink-0 flex-col border-r py-3 pr-2 lg:flex"
        >
          <Button
            variant="ghost"
            disabled={isRunning || processingFiles}
            className="justify-start"
            onClick={newConversation}
          >
            <Plus className="size-4" /> Nova conversa
          </Button>
          <div className="min-h-0 flex-1 overflow-y-auto py-2">
            {savedChats.length
              ? savedChats.map((chat) => (
                  <AiHistoryItem
                    key={chat.id}
                    chat={chat}
                    active={chat.id === chatId}
                    disabled={isRunning || processingFiles}
                    onOpen={() => openConversation(chat.id)}
                    onTogglePinned={() => void togglePinned(chat.id)}
                    onDelete={() => void deleteConversation(chat.id)}
                  />
                ))
              : !chatHistory.isLoading &&
                !chatHistory.error && (
                  <p className="px-3 py-2 text-xs text-muted-foreground">Nenhuma conversa salva.</p>
                )}
            <AiHistoryMore {...chatHistory} />
          </div>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">{content}</div>
      </section>
    );
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next && speech.listening) speech.stop();
        setOpen(next);
      }}
      modal={false}
      disablePointerDismissal
    >
      <Dialog.Trigger
        render={
          <Button
            type="button"
            size="icon"
            className="fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 size-12 rounded-full shadow-lg sm:right-6 sm:bottom-6"
            aria-label={open ? "Fechar assistente IA" : "Abrir assistente IA"}
          />
        }
      >
        {open ? <X className="size-5" /> : <MessageCircle className="size-5" />}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Popup
          initialFocus={composer}
          className="fixed inset-x-2 bottom-[max(4.75rem,calc(env(safe-area-inset-bottom)+4rem))] z-40 flex h-[min(40rem,calc(100dvh-6rem))] min-h-0 flex-col overflow-hidden rounded-2xl border bg-background text-foreground shadow-2xl outline-none sm:inset-x-auto sm:right-6 sm:bottom-22 sm:w-[26rem]"
        >
          {content}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
