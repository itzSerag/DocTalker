import { MODELS, type ModelType } from "../api/models";
import { Popover } from "./Popover";
import {
  popoverPosition,
  type PopoverPosition,
} from "../utils/popoverPosition";
import { renderMarkdown } from "../utils/renderMarkdown";
import React, {
  useState,
  useRef,
  useEffect,
  useCallback,
  useMemo,
} from "react";
import {
  Send,
  Sparkles,
  ChevronDown,
  FileText,
  Globe,
  Video,
  Image,
  LockKeyhole,
  Loader2,
  Copy,
  Check,
  Paperclip,
  Bot,
  User,
  UploadCloud,
} from "lucide-react";
import { chatApi, type ChatMessage } from "../api/chatApi";
import { readEvents } from "../utils/eventStream";
import { useAuth } from "../context/AuthContext";

interface ChatPanelProps {
  chatId?: string | null;
  onOpenUploadModal: (
    tab: "file" | "folder" | "web" | "youtube" | "ocr",
  ) => void;
  onJumpToPage: (page: number, fileName?: string) => void;
  className?: string;
}

interface MessageBubbleProps {
  msg: ChatMessage;
  onCitationClick: (page: number, fileName?: string) => void;
}

const MessageBubble: React.FC<MessageBubbleProps> = ({
  msg,
  onCitationClick,
}) => {
  const [copied, setCopied] = useState(false);
  const isUser = msg.role === "user";
  const isError =
    !isUser &&
    (msg.content.toLowerCase().includes("fetch failed") ||
      msg.content.toLowerCase().includes("could not be generated"));

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className={`flex gap-3 group ${isUser ? "flex-row-reverse" : "flex-row"}`}
    >
      {/* Sender Avatar */}
      <div
        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 text-xs font-semibold ${
          isUser
            ? "bg-surface-2 border border-white/10 text-slate-300"
            : "bg-brand-500/10 border border-brand-400/20 text-brand-300"
        }`}
      >
        {isUser ? <User size={13} /> : <Bot size={13} />}
      </div>

      {/* Bubble Content */}
      <div
        className={`flex flex-col gap-1.5 min-w-0 max-w-[88%] ${isUser ? "items-end" : "items-start"}`}
      >
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-medium text-slate-400">
            {isUser ? "You" : "DocTalker AI"}
          </span>
          {msg.model && !isUser && (
            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-surface-2/80 text-slate-400 border border-white/5">
              {msg.model === "openai"
                ? "OpenAI · previous model"
                : msg.model === "gemini-hydrogen"
                  ? "Gemini Hydrogen"
                  : "Gemini 3.8 Flash"}
            </span>
          )}
        </div>

        {/* Text Container */}
        <div
          className={`break-words text-sm leading-relaxed rounded-2xl ${
            isUser
              ? "bg-surface-2/90 border border-white/10 text-slate-100 px-4 py-3 rounded-tr-xs shadow-sm"
              : isError
                ? "bg-red-950/20 border border-red-500/30 text-red-200 px-4 py-3 rounded-tl-xs"
                : "bg-surface-0/90 border border-white/[0.08] text-slate-200 px-4 py-3.5 rounded-tl-xs shadow-sm"
          }`}
        >
          {isUser ? (
            <p className="whitespace-pre-wrap">{msg.content}</p>
          ) : isError ? (
            <div className="space-y-1.5">
              <p className="font-semibold text-xs text-red-400 flex items-center gap-1.5">
                <span>Query failed</span>
              </p>
              <p className="text-xs text-red-300/80">{msg.content}</p>
            </div>
          ) : (
            <div
              className="prose prose-invert prose-sm max-w-none text-slate-200 [&>p]:leading-relaxed [&>strong]:text-white [&>strong]:font-semibold"
              dangerouslySetInnerHTML={{ __html: renderMarkdown(msg.content) }}
            />
          )}
        </div>

        {/* Citations */}
        {msg.citations && msg.citations.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Sources:
            </span>
            {msg.citations.map((c, i) => (
              <button
                key={i}
                onClick={() =>
                  onCitationClick(c.pageNumber ?? c.page ?? 1, c.fileName)
                }
                className="citation-chip inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/10 text-amber-300 border border-amber-500/20 hover:bg-amber-500/20 transition"
                title={c.rawText || c.snippet}
              >
                <FileText size={10} />
                <span>
                  {c.fileName ? `${c.fileName} · ` : ""}
                  {(c.pageNumber ?? c.page)
                    ? `Page ${c.pageNumber ?? c.page}`
                    : "Source"}
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Copy button */}
        {!isUser && !isError && (
          <button
            onClick={handleCopy}
            className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400 hover:text-slate-200 transition-opacity pt-0.5"
          >
            {copied ? (
              <>
                <Check size={11} className="text-emerald-400" /> Copied
              </>
            ) : (
              <>
                <Copy size={11} /> Copy
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
};

export const ChatPanel: React.FC<ChatPanelProps> = ({
  chatId,
  onOpenUploadModal,
  onJumpToPage,
  className = "",
}) => {
  const { refreshUser } = useAuth();
  const [chatMessages, setChatMessages] = useState<{
    chatId: string | null;
    items: ChatMessage[];
  }>({ chatId: null, items: [] });
  const messages = useMemo(
    () => (chatMessages.chatId === chatId ? chatMessages.items : []),
    [chatMessages, chatId],
  );
  const loadingHistory = Boolean(chatId && chatMessages.chatId !== chatId);
  const setMessages = useCallback(
    (update: ChatMessage[] | ((current: ChatMessage[]) => ChatMessage[])) => {
      setChatMessages((current) => ({
        chatId: chatId ?? null,
        items:
          typeof update === "function"
            ? update(current.chatId === (chatId ?? null) ? current.items : [])
            : update,
      }));
    },
    [chatId],
  );
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [selectedModel, setSelectedModel] = useState<ModelType>("gemini-text");
  const [showModelMenu, setShowModelMenu] = useState<PopoverPosition | null>(
    null,
  );
  const [showAttachMenu, setShowAttachMenu] = useState<PopoverPosition | null>(
    null,
  );
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const requestRef = useRef<AbortController | null>(null);
  useEffect(() => () => requestRef.current?.abort(), []);

  // Load chat messages when active chatId changes
  useEffect(() => {
    if (!chatId) {
      return;
    }

    let isCurrent = true;
    chatApi
      .getChat(chatId)
      .then((res) => {
        if (!isCurrent) return;
        if (res.chat && res.chat.messages) {
          const formatted: ChatMessage[] = res.chat.messages.map((m) => ({
            role: m.role,
            content: m.content,
            model: m.model,
            createdAt: m.createdAt,
            citations: m.citations,
          }));
          setMessages(formatted);
        } else {
          setMessages([]);
        }
      })
      .catch((err) => {
        console.error("Failed to load chat history:", err);
        if (isCurrent) setMessages([]);
      });

    return () => {
      isCurrent = false;
    };
  }, [chatId, setMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSendPrompt = (promptText: string) => {
    setInput(promptText);
    inputRef.current?.focus();
  };

  const handleSend = async () => {
    const text = input.trim();
    if (!text || loading || loadingHistory) return;

    if (!chatId) {
      onOpenUploadModal("file");
      return;
    }

    const userMsg: ChatMessage = { role: "user", content: text };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    const controller = new AbortController();
    requestRef.current = controller;
    const botMessageId = `assistant-${Date.now()}`;
    try {
      const response = await chatApi.streamQuery(
        chatId,
        text,
        selectedModel,
        controller.signal,
      );
      if (!response.body) throw new Error("No response stream available.");
      setMessages((prev) => [
        ...prev,
        {
          _id: botMessageId,
          role: "assistant",
          model: selectedModel,
          content: "",
          citations: [],
        },
      ]);
      let completed = false;
      for await (const event of readEvents(response.body)) {
        if (controller.signal.aborted) return;
        if (event.event === "end" || event.data === "[DONE]") {
          completed = true;
          break;
        }
        const data = JSON.parse(event.data) as {
          message?: string;
          chunk?: string;
          topChunks?: NonNullable<ChatMessage["citations"]>;
        };
        if (event.event === "error")
          throw new Error(
            data.message ||
              "The response could not be generated. Please try again.",
          );
        setMessages((prev) =>
          prev.map((msg) =>
            msg._id === botMessageId
              ? {
                  ...msg,
                  content: msg.content + (data.chunk || ""),
                  citations: data.topChunks ?? msg.citations,
                }
              : msg,
          ),
        );
      }
      if (!completed)
        throw new Error("The connection was interrupted. Please try again.");
      void refreshUser().catch(() => {});
    } catch (err) {
      if (controller.signal.aborted) return;
      const message =
        err instanceof Error
          ? err.message
          : "The response could not be generated. Please try again.";
      setMessages((prev) => [
        ...prev.filter((msg) => msg._id !== botMessageId || msg.content),
        {
          role: "assistant",
          content: `The response could not be generated: ${message}`,
          model: selectedModel,
        },
      ]);
      setInput(text);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      handleSend();
    }
  };

  const activeModel = MODELS.find((m) => m.id === selectedModel) || MODELS[0];

  return (
    <div className={`chat-panel ${className}`}>
      {/* ── Top Bar ── */}
      <div className="chat-panel-header">
        <div className="flex items-center gap-2.5">
          <div className="w-1.5 h-1.5 rounded-full bg-brand-400" />
          <span className="text-xs font-semibold tracking-tight text-slate-200">
            Ask your sources
          </span>
        </div>

        <div>
          <button
            onClick={(event) =>
              setShowModelMenu(
                showModelMenu
                  ? null
                  : popoverPosition(event.currentTarget, "down"),
              )
            }
            className="model-trigger"
            id="btn-model-selector"
            aria-haspopup="menu"
            aria-expanded={!!showModelMenu}
            aria-controls="model-menu"
          >
            <span>{activeModel.label}</span>
            <ChevronDown size={14} />
          </button>
          {showModelMenu && (
            <Popover
              id="model-menu"
              position={showModelMenu}
              onClose={() => setShowModelMenu(null)}
              label="Choose an AI model"
            >
              <p className="popover-heading">Choose your assistant</p>
              {MODELS.map((model) => (
                <button
                  role="menuitem"
                  key={model.id}
                  onClick={() => {
                    setSelectedModel(model.id);
                    setShowModelMenu(null);
                  }}
                  className="model-option"
                >
                  <span>
                    <strong>{model.label}</strong>
                    <small>{model.description}</small>
                  </span>
                  {selectedModel === model.id && <Check size={17} />}
                </button>
              ))}
              <div className="coming-soon-models">
                <LockKeyhole size={14} />
                <span>
                  OpenAI & other models <small>Coming soon</small>
                </span>
              </div>
            </Popover>
          )}
        </div>
      </div>

      {/* ── Message Feed ── */}
      <div className="chat-feed">
        {chatId && loadingHistory ? (
          <div className="flex flex-col items-center justify-center h-full text-center p-6 space-y-3">
            <Loader2 className="w-5 h-5 animate-spin text-brand-400" />
            <p className="text-xs text-slate-400">
              Loading conversation history…
            </p>
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center px-4 py-8 max-w-sm mx-auto">
            <div className="w-11 h-11 rounded-2xl bg-brand-500/10 border border-brand-500/20 flex items-center justify-center text-brand-400 mb-4 shadow-sm">
              <Sparkles size={20} />
            </div>
            <h3 className="text-sm font-semibold text-slate-200">
              {chatId ? "Explore this document" : "No document active"}
            </h3>
            <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
              {chatId
                ? "Ask a question, get a summary, or explore an idea. Check the source excerpts alongside each answer."
                : "Upload a PDF, link a website or YouTube video, or import notes to begin."}
            </p>

            {chatId ? (
              <div className="w-full mt-6 space-y-2 text-left">
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                  Quick Prompts
                </span>
                {[
                  "Summarize the key points of this document",
                  "What are the main actionable takeaways?",
                  "Extract any metrics, tables, and important dates",
                ].map((prompt, i) => (
                  <button
                    key={i}
                    onClick={() => handleSendPrompt(prompt)}
                    className="w-full text-left p-3 rounded-xl text-xs bg-surface-1/60 hover:bg-surface-1 border border-white/[0.08] hover:border-brand-500/40 text-slate-300 hover:text-white transition-all flex items-center justify-between group"
                  >
                    <span>{prompt}</span>
                    <Send
                      size={12}
                      className="opacity-0 group-hover:opacity-100 text-brand-400 transition-opacity shrink-0 ml-2"
                    />
                  </button>
                ))}
              </div>
            ) : (
              <button
                onClick={() => onOpenUploadModal("file")}
                className="mt-6 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold shadow-md shadow-brand-600/20 transition-all"
              >
                <UploadCloud size={14} />
                <span>Upload Document</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4 max-w-2xl mx-auto">
            {messages.map((msg, i) => (
              <div key={i} className="animate-slide-up">
                <MessageBubble msg={msg} onCitationClick={onJumpToPage} />
              </div>
            ))}

            {/* Streaming / thinking indicator */}
            {loading && (
              <div className="flex items-center gap-3 animate-fade-in pl-1">
                <div className="w-7 h-7 rounded-lg flex items-center justify-center bg-brand-500/10 border border-brand-400/20 text-brand-300">
                  <Bot size={13} />
                </div>
                <div className="rounded-2xl rounded-tl-xs px-4 py-3 bg-surface-0 border border-white/[0.08] flex items-center gap-1.5">
                  <div className="w-1.5 h-1.5 rounded-full bg-brand-400 animate-pulse" />
                  <div className="w-1.5 h-1.5 rounded-full bg-brand-400 animate-pulse [animation-delay:200ms]" />
                  <div className="w-1.5 h-1.5 rounded-full bg-brand-400 animate-pulse [animation-delay:400ms]" />
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* ── Input Area ── */}
      <div className="chat-composer">
        <div className="relative rounded-2xl border border-white/10 bg-surface-1/80 shadow-lg focus-within:border-brand-500/60 focus-within:ring-1 focus-within:ring-brand-500/20 transition-all">
          <textarea
            aria-label="Ask a question about your sources"
            maxLength={10000}
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={2}
            placeholder={
              chatId
                ? "Ask a question about your sources…"
                : "Upload or select a document to start asking questions…"
            }
            className="chat-question"
            style={{ maxHeight: "140px", minHeight: "52px" }}
          />

          {/* Action Toolbar Inside Box */}
          <div className="flex items-center justify-between px-3 pb-2.5 pt-1">
            <div>
              <button
                type="button"
                className="source-trigger"
                aria-haspopup="menu"
                aria-expanded={!!showAttachMenu}
                aria-controls="source-menu"
                onClick={(event) =>
                  setShowAttachMenu(
                    showAttachMenu
                      ? null
                      : popoverPosition(event.currentTarget, "up"),
                  )
                }
              >
                <Paperclip size={16} /> Add source
              </button>
              {showAttachMenu && (
                <Popover
                  id="source-menu"
                  position={showAttachMenu}
                  onClose={() => setShowAttachMenu(null)}
                  label="Add a source"
                >
                  <p className="popover-heading">Bring something to read</p>
                  {[
                    { id: "file" as const, label: "Document", Icon: FileText },
                    {
                      id: "folder" as const,
                      label: "Multiple documents",
                      Icon: FileText,
                    },
                    { id: "web" as const, label: "Web link", Icon: Globe },
                    {
                      id: "youtube" as const,
                      label: "YouTube video",
                      Icon: Video,
                    },
                    {
                      id: "ocr" as const,
                      label: "Image or handwritten note",
                      Icon: Image,
                    },
                  ].map(({ id, label, Icon }) => (
                    <button
                      role="menuitem"
                      key={id}
                      className="source-option"
                      onClick={() => {
                        setShowAttachMenu(null);
                        onOpenUploadModal(id);
                      }}
                    >
                      <Icon size={17} />
                      {label}
                    </button>
                  ))}
                </Popover>
              )}
            </div>

            {/* Model indicator & Send Button */}
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-slate-500 font-mono hidden sm:inline">
                {activeModel.label}
              </span>
              <button
                onClick={handleSend}
                disabled={!input.trim() || loading || loadingHistory}
                className="send-question"
                id="btn-send-message"
                title="Send query"
              >
                {loading ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <Send size={12} />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ChatPanel;
