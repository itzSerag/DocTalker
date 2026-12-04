import React, { useEffect, useState, useRef } from "react";
import { Download, ExternalLink, FileText, FolderOpen } from "lucide-react";
import { documentApi } from "../api/documentApi";

export interface WorkspaceSourceFile {
  FileName: string;
  FileURL?: string;
  Chunks?: Array<{
    rawText: string;
    pageNumber?: number | null;
    fileName?: string;
  }>;
}

interface DocumentViewerProps {
  chatId?: string | null;
  documentTitle?: string;
  files?: WorkspaceSourceFile[];
  isLoading?: boolean;
  citation?: { page: number; fileName?: string } | null;
  onAddSource?: () => void;
}

export const DocumentViewer: React.FC<DocumentViewerProps> = ({
  chatId,
  documentTitle,
  files = [],
  isLoading = false,
  citation,
  onAddSource,
}) => {
  const [selection, setSelection] = useState<{
    key: string;
    citation: typeof citation;
  } | null>(null);
  const activeFileKey =
    selection?.citation === citation ? selection?.key : null;
  const citationIndex = files.findIndex(
    (file) => file.FileName === citation?.fileName,
  );
  const selectedIndex = files.findIndex(
    (file, index) => `${file.FileName}:${index}` === activeFileKey,
  );
  const activeIndex =
    selectedIndex < 0 ? Math.max(0, citationIndex) : selectedIndex;
  const activeFile = files[activeIndex];
  const isPdf = activeFile?.FileName.toLowerCase().endsWith(".pdf");
  const isImage = /\.(png|jpe?g|webp)$/i.test(activeFile?.FileName || "");
  const previewKey = `${chatId || ""}:${activeIndex}`;
  const [preview, setPreview] = useState<{ key: string; url: string } | null>(
    null,
  );
  const [previewError, setPreviewError] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const currentPreviewError =
    previewError?.key === previewKey ? previewError.message : null;
  const previewUrl = preview?.key === previewKey ? preview.url : null;
  const textRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (citation)
      textRef.current
        ?.querySelector(`[data-page="${citation.page}"]`)
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [citation, activeIndex]);

  useEffect(() => {
    if (!chatId || !activeFile || (!isPdf && !isImage)) return;
    const controller = new AbortController();
    let objectUrl: string | null = null;
    documentApi
      .getChatFile(chatId, activeIndex, controller.signal)
      .then((blob) => {
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setPreview({ key: previewKey, url: objectUrl });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setPreviewError({
            key: previewKey,
            message:
              error instanceof Error
                ? error.message
                : "Could not load the PDF preview.",
          });
        }
      });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [chatId, activeIndex, activeFile, isPdf, isImage, previewKey]);

  return (
    <section className="source-viewer">
      <header className="flex min-h-14 items-center justify-between gap-3 border-b border-white/[0.08] bg-surface-0/90 px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          {files.length > 1 ? (
            <FolderOpen size={16} className="shrink-0 text-brand-400" />
          ) : (
            <FileText size={16} className="shrink-0 text-brand-400" />
          )}
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold">
              {documentTitle || "Your sources"}
            </h2>
            <p className="text-[11px] text-slate-400">
              {files.length
                ? `${files.length} ${files.length === 1 ? "source" : "sources"} in this workspace`
                : "Your private research workspace"}
            </p>
          </div>
        </div>
        {previewUrl && (
          <div className="flex shrink-0 items-center gap-1">
            <a
              href={previewUrl}
              download={activeFile.FileName}
              className="rounded-lg p-2 text-slate-400 transition hover:bg-white/5 hover:text-white"
              aria-label="Download source"
              title="Download source"
            >
              <Download size={15} />
            </a>
            <a
              href={previewUrl}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg p-2 text-slate-400 transition hover:bg-white/5 hover:text-white"
              aria-label="Open source in new tab"
              title="Open source"
            >
              <ExternalLink size={15} />
            </a>
          </div>
        )}
      </header>

      {files.length > 1 && (
        <nav
          aria-label="Files in this folder chat"
          className="flex shrink-0 gap-2 overflow-x-auto border-b border-white/[0.08] px-4 py-2"
        >
          {files.map((file, index) => (
            <button
              key={`${file.FileName}-${index}`}
              onClick={() =>
                setSelection({ key: `${file.FileName}:${index}`, citation })
              }
              className={`max-w-56 truncate rounded-lg px-3 py-1.5 text-xs transition ${index === activeIndex ? "bg-brand-500/20 text-brand-200 ring-1 ring-brand-400/40" : "text-slate-400 hover:bg-white/5 hover:text-white"}`}
              title={file.FileName}
            >
              {file.FileName}
            </button>
          ))}
        </nav>
      )}

      <div ref={textRef} className="source-viewer-content">
        {isLoading ? (
          <div className="flex h-full items-center justify-center text-sm text-slate-400">
            Loading your source…
          </div>
        ) : !activeFile ? (
          <div className="source-empty">
            <div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl border border-brand-400/20 bg-brand-500/10 text-brand-300">
              <FileText size={23} />
            </div>
            <h3 className="text-base font-semibold">
              A place for your sources.
            </h3>
            <p className="mt-2 max-w-sm text-sm leading-6 text-slate-400">
              Add a document, a link, or an image. Your source stays here while
              you explore it in the conversation.
            </p>
            <button
              onClick={onAddSource}
              className="btn btn-primary btn-lg mt-6"
            >
              Add your first source
            </button>
          </div>
        ) : isPdf || isImage ? (
          previewUrl ? (
            <div className="relative h-full w-full bg-canvas flex flex-col">
              {isImage ? (
                <img
                  src={previewUrl}
                  alt={activeFile.FileName}
                  className="source-image"
                />
              ) : (
                <iframe
                  key={`${previewUrl}:${citation?.page || 1}`}
                  src={`${previewUrl}#page=${citation?.page || 1}&toolbar=1&navpanes=0&view=FitH`}
                  title={activeFile.FileName}
                  className="h-full w-full flex-1 border-0"
                />
              )}
            </div>
          ) : (
            <div className="flex h-full min-h-80 flex-col items-center justify-center gap-3 text-sm text-slate-400">
              {!currentPreviewError && (
                <div className="h-6 w-6 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
              )}
              <span>
                {currentPreviewError || "Rendering document preview…"}
              </span>
            </div>
          )
        ) : activeFile.Chunks?.length ? (
          <article className="source-paper">
            {activeFile.Chunks.map((chunk, index) => (
              <section
                data-page={chunk.pageNumber}
                key={`${chunk.fileName || activeFile.FileName}-${index}`}
                className="source-paper-section"
              >
                <div className="mb-3 flex items-center justify-between gap-3 text-[11px] uppercase tracking-[0.14em] text-slate-500">
                  <span>{chunk.fileName || activeFile.FileName}</span>
                  {chunk.pageNumber ? (
                    <span>Page {chunk.pageNumber}</span>
                  ) : (
                    <span>Excerpt {index + 1}</span>
                  )}
                </div>
                <p className="source-paper-text">{chunk.rawText}</p>
              </section>
            ))}
          </article>
        ) : (
          <div className="mx-auto flex h-full min-h-80 max-w-lg flex-col items-center justify-center px-8 text-center">
            <FileText size={24} className="mb-3 text-slate-500" />
            <h3 className="font-medium">Source preview isn’t available yet</h3>
            <p className="mt-2 text-sm leading-6 text-slate-400">
              The source is uploaded, but no readable text is available to
              preview. You can still open the original file if it is accessible.
            </p>
          </div>
        )}
      </div>
    </section>
  );
};

export default DocumentViewer;
