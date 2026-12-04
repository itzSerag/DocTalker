import { useRef, useState, type FormEvent } from "react";
import {
  X,
  FileText,
  FolderOpen,
  Globe,
  Video,
  Image,
  UploadCloud,
  Loader2,
  ArrowRight,
  AlertCircle,
  Check,
} from "lucide-react";
import { documentApi } from "../api/documentApi";
import { useAuth } from "../context/AuthContext";
import { useModal } from "../hooks/useModal";
import { apiError } from "../utils/apiError";

type SourceType = "file" | "folder" | "web" | "youtube" | "ocr";
const SOURCES = [
  { id: "file" as const, label: "Document", Icon: FileText },
  { id: "folder" as const, label: "Multiple files", Icon: FolderOpen },
  { id: "web" as const, label: "Web link", Icon: Globe },
  { id: "youtube" as const, label: "YouTube", Icon: Video },
  { id: "ocr" as const, label: "Image", Icon: Image },
];
interface Props {
  isOpen: boolean;
  initialTab?: SourceType;
  onClose: () => void;
  onUploadSuccess?: (data: Record<string, unknown>) => void;
}
export function UploadModal({
  isOpen,
  initialTab = "file",
  onClose,
  onUploadSuccess,
}: Props) {
  const { user } = useAuth();
  const [tab, setTab] = useState<SourceType>(initialTab);
  const [files, setFiles] = useState<File[]>([]);
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [phase, setPhase] = useState<"idle" | "upload" | "index">("idle");
  const [pending, setPending] = useState<{
    chatId: string;
    data: Record<string, unknown>;
  } | null>(null);
  const busy = phase !== "idle";
  const ref = useModal(isOpen, onClose, busy);
  const input = useRef<HTMLInputElement>(null);
  const formats =
    user?.subscription === "Gold"
      ? ["pdf", "docx", "txt"]
      : user?.subscription === "Premium" || user?.subscription === "admin"
        ? ["pdf", "docx", "txt", "csv"]
        : ["pdf"];
  const accept =
    tab === "ocr"
      ? "image/png,image/jpeg,image/webp"
      : formats.map((ext) => `.${ext}`).join(",");
  const isUrl = tab === "web" || tab === "youtube";
  const selectFiles = (selected: File[]) => {
    setError("");
    if (pending || busy) return;
    if (!selected.length) return;
    if (selected.length > (tab === "folder" ? 20 : 1)) {
      setError(
        tab === "folder"
          ? "Choose up to 20 files at a time."
          : "Choose one file. Use Multiple files for a collection.",
      );
      return;
    }
    if (selected.some((file) => !file.size || file.size > 50 * 1024 * 1024)) {
      setError("Each file must contain content and be 50 MB or smaller.");
      return;
    }
    if (
      selected.some((file) =>
        tab === "ocr"
          ? !["image/png", "image/jpeg", "image/webp"].includes(file.type)
          : !formats.includes(file.name.split(".").pop()?.toLowerCase() || ""),
      )
    ) {
      setError(
        tab === "ocr"
          ? "Choose a PNG, JPEG, or WebP image."
          : `Your plan supports ${formats.join(", ").toUpperCase()} files.`,
      );
      return;
    }
    setFiles(selected);
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError("");
    if (!pending) {
      if (isUrl) {
        try {
          const parsed = new URL(url.trim());
          if (!["http:", "https:"].includes(parsed.protocol)) throw new Error();
          if (
            tab === "youtube" &&
            ![
              "youtube.com",
              "www.youtube.com",
              "m.youtube.com",
              "youtu.be",
            ].includes(parsed.hostname)
          ) {
            setError("Enter a youtube.com or youtu.be video link.");
            return;
          }
        } catch {
          setError("Enter a full link starting with https://.");
          return;
        }
      } else if (!files.length) {
        setError("Choose a file to continue.");
        return;
      }
      if (tab === "folder" && !name.trim()) {
        setError("Give this collection a name.");
        return;
      }
    }
    setPhase(pending ? "index" : "upload");
    try {
      let current = pending;
      if (!current) {
        const data = isUrl
          ? await documentApi.extractContent(url.trim())
          : tab === "ocr"
            ? await documentApi.uploadHandwritten(files[0])
            : tab === "folder"
              ? await documentApi.uploadFolder(files, name.trim())
              : await documentApi.uploadFile(files[0]);
        const chatId = data.chatId || data.data?.chatId;
        if (!chatId) throw new Error("The server did not return a source ID.");
        current = { chatId, data };
        setPending(current);
      }
      setPhase("index");
      await documentApi.processDocument(current.chatId);
      onUploadSuccess?.(current.data);
    } catch (err) {
      setError(
        apiError(err, "We couldn’t prepare this source. Please try again."),
      );
    } finally {
      setPhase("idle");
    }
  };
  if (!isOpen) return null;
  return (
    <div className="source-dialog-overlay" onClick={() => !busy && onClose()}>
      <div
        className="source-dialog"
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="source-dialog-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <div>
            <span className="eyebrow">Your next conversation starts here</span>
            <h2 id="source-dialog-title">Add a source</h2>
          </div>
          <button
            onClick={onClose}
            disabled={busy}
            className="dialog-close"
            aria-label="Close upload"
          >
            <X size={20} />
          </button>
        </header>
        <div className="source-type-tabs" aria-label="Source type">
          {SOURCES.map(({ id, label, Icon }) => (
            <button
              type="button"
              key={id}
              aria-pressed={tab === id}
              disabled={busy || !!pending}
              onClick={() => {
                setTab(id);
                setFiles([]);
                setError("");
                setUrl("");
              }}
            >
              <Icon size={17} />
              {label}
            </button>
          ))}
        </div>
        <form onSubmit={submit} className="source-dialog-body">
          <fieldset disabled={busy || !!pending}>
            {tab === "folder" && (
              <label className="workspace-field">
                Collection name
                <input
                  name="collection"
                  required
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Dissertation research"
                />
              </label>
            )}
            {isUrl ? (
              <>
                <label className="workspace-field" htmlFor="source-url">
                  {tab === "youtube" ? "YouTube video link" : "Webpage link"}
                </label>
                <input
                  id="source-url"
                  className="workspace-input"
                  name="url"
                  type="url"
                  required
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder={
                    tab === "youtube"
                      ? "https://www.youtube.com/watch?v=…"
                      : "https://example.com/article"
                  }
                />
                <p className="source-help">
                  {tab === "youtube"
                    ? "The video needs an available transcript. Private videos and videos without captions may not work."
                    : "Use a public article or webpage. Pages behind sign-in or paywalls can’t be imported."}
                </p>
              </>
            ) : (
              <>
                <input
                  ref={input}
                  className="sr-only"
                  tabIndex={-1}
                  type="file"
                  aria-label={
                    tab === "ocr" ? "Select image" : "Select documents"
                  }
                  accept={accept}
                  multiple={tab === "folder"}
                  onChange={(e) => {
                    selectFiles(Array.from(e.target.files || []));
                    e.target.value = "";
                  }}
                />
                <button
                  type="button"
                  className="file-drop-area"
                  onClick={() => input.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    selectFiles(Array.from(e.dataTransfer.files));
                  }}
                >
                  <span className="upload-icon">
                    <UploadCloud size={27} strokeWidth={1.5} />
                  </span>
                  <strong>
                    {files.length
                      ? "Choose a different file"
                      : tab === "folder"
                        ? "Choose your documents"
                        : tab === "ocr"
                          ? "Choose an image"
                          : "Choose a document"}
                  </strong>
                  <span>or drag and drop it here</span>
                  <small>
                    {tab === "ocr"
                      ? "PNG, JPEG, WebP"
                      : formats.join(", ").toUpperCase()}{" "}
                    · Up to 50 MB per file
                  </small>
                </button>
                {files.length > 0 && (
                  <ul className="selected-source-files">
                    {files.map((file, index) => (
                      <li key={`${file.name}-${index}`}>
                        <FileText size={17} />
                        <span>
                          {file.name}
                          <small>
                            {(file.size / 1024 / 1024).toFixed(2)} MB
                          </small>
                        </span>
                        <Check size={16} />
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </fieldset>
          {error && (
            <p role="alert" className="source-error">
              <AlertCircle size={17} />
              <span>
                {error}
                {pending && (
                  <small>
                    Your source is saved. Retry indexing without uploading it
                    again.
                  </small>
                )}
              </span>
            </p>
          )}
          {busy && (
            <p role="status" className="source-status">
              <Loader2 size={17} className="animate-spin" />
              {phase === "index"
                ? "Preparing your source for questions…"
                : isUrl
                  ? "Reading this link…"
                  : "Uploading your source…"}
            </p>
          )}
          <footer>
            <span>
              {pending
                ? "Source saved securely"
                : "Sources are added to your account"}
            </span>
            <button
              type="submit"
              className="btn btn-primary btn-md"
              disabled={busy}
            >
              {busy ? "Working…" : pending ? "Retry indexing" : "Add source"}
              {!busy && <ArrowRight size={16} />}
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
