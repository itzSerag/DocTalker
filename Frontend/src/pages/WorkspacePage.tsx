import { useState, useEffect, useCallback } from "react";
import { Sidebar } from "../components/Sidebar";
import {
  DocumentViewer,
  type WorkspaceSourceFile,
} from "../components/DocumentViewer";
import { ChatPanel } from "../components/ChatPanel";
import { UploadModal } from "../components/UploadModal";
import { PricingModal } from "../components/PricingModal";
import { MobileHeader } from "../components/layout/MobileHeader";
import { chatApi } from "../api/chatApi";
import { useAuth } from "../context/AuthContext";

interface ChatItem {
  id: string;
  chatName: string;
}

export function WorkspacePage() {
  const { refreshUser } = useAuth();
  const [chats, setChats] = useState<ChatItem[]>([]);
  const [chatsLoading, setChatsLoading] = useState(true);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [documentName, setDocumentName] = useState<string>(
    "Select or Upload a Document",
  );
  const [documentFiles, setDocumentFiles] = useState<WorkspaceSourceFile[]>([]);
  const [loadedChatId, setLoadedChatId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [citation, setCitation] = useState<{
    page: number;
    fileName?: string;
  } | null>(null);

  // Mobile layout state
  const [mobileView, setMobileView] = useState<"document" | "chat">("chat");
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  // Modals state
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [uploadModalTab, setUploadModalTab] = useState<
    "file" | "folder" | "web" | "youtube" | "ocr"
  >("file");
  const [isPricingModalOpen, setIsPricingModalOpen] = useState(false);

  // Fetch all chats for authenticated user
  const fetchChats = useCallback(async (selectChatId?: string) => {
    try {
      setChatsLoading(true);
      setError(null);
      const res = await chatApi.getAllChats();
      const allChats = res.allChats || [];
      setChats(allChats);

      if (selectChatId) {
        setActiveChatId(selectChatId);
      } else if (allChats.length > 0) {
        setActiveChatId((prev) =>
          prev && allChats.some((c) => c.id === prev) ? prev : allChats[0].id,
        );
      } else {
        setActiveChatId(null);
        setDocumentName("Select or Upload a Document");
        setDocumentFiles([]);
      }
    } catch (err) {
      console.error("Failed to load user chats:", err);
      setError("We couldn’t load your conversations. Please try again.");
    } finally {
      setChatsLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void fetchChats(), 0);
    return () => window.clearTimeout(timer);
  }, [fetchChats]);

  // When activeChatId changes, fetch chat details to get document title
  useEffect(() => {
    if (!activeChatId) return;

    let isMounted = true;
    chatApi
      .getChat(activeChatId)
      .then((res) => {
        if (!isMounted) return;
        if (res.chat) {
          const doc = res.chat.documentId as unknown as {
            FileName?: string;
            Files?: WorkspaceSourceFile[];
          } | null;
          const name =
            doc?.FileName ||
            res.chat.title ||
            res.chat.chatName ||
            "Active Document";
          setDocumentName(name);
          setDocumentFiles(doc?.Files || []);
        } else {
          setDocumentFiles([]);
        }
        setLoadedChatId(activeChatId);
      })
      .catch((err) => {
        console.error("Failed to fetch chat details:", err);
        if (isMounted) {
          setError("We couldn’t load this source. Please try again.");
          setDocumentFiles([]);
          setLoadedChatId(activeChatId);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [activeChatId]);

  const handleOpenUploadModal = (
    tab: "file" | "folder" | "web" | "youtube" | "ocr",
  ) => {
    setUploadModalTab(tab);
    setIsUploadModalOpen(true);
  };

  const handleNewChat = () => {
    // Open upload modal to index a new document/source
    handleOpenUploadModal("file");
  };

  const handleJumpToPage = (page: number, fileName?: string) => {
    setCitation({ page, fileName });
    setMobileView("document");
  };

  const handleUploadSuccess = async (data: Record<string, unknown>) => {
    const docData = data as {
      chatId?: string;
      documentId?: string;
      data?: { chatId?: string; documentId?: string; documentName?: string };
      documentName?: string;
    };

    const newChatId = docData.chatId || docData.data?.chatId;

    if (docData?.data?.documentName || docData?.documentName) {
      setDocumentName(
        docData?.data?.documentName ||
          docData?.documentName ||
          "Uploaded Document",
      );
    }

    setIsUploadModalOpen(false);
    // Refresh chats and switch to newly created chat
    await fetchChats(newChatId);
    void refreshUser().catch(() => {});
    setMobileView("chat");
  };

  return (
    <div
      className="workspace flex flex-col lg:flex-row w-full h-dvh overflow-hidden antialiased font-sans"
      style={{
        background: "var(--color-canvas)",
        color: "var(--color-text-primary)",
      }}
    >
      {/* Mobile Top Header (only visible on < 1024px) */}
      <MobileHeader
        activeView={mobileView}
        onToggleView={(view) => setMobileView(view)}
        onOpenSidebar={() => setIsMobileSidebarOpen(true)}
        onOpenPricing={() => setIsPricingModalOpen(true)}
        documentTitle={documentName}
      />

      {/* Sidebar: Desktop persistent + Mobile slide-over drawer */}
      <Sidebar
        chats={chats}
        chatsLoading={chatsLoading}
        activeChatId={activeChatId}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        onSelectChat={(id) => {
          setActiveChatId(id);
          setCitation(null);
          setError(null);
        }}
        onNewChat={handleNewChat}
        onOpenUpload={() => handleOpenUploadModal("file")}
        onOpenPricing={() => setIsPricingModalOpen(true)}
      />

      {/* Workspace Area */}
      <main className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden relative lg:p-4 lg:gap-3">
        <div className="hidden lg:flex items-center justify-between px-1 pb-1">
          <div>
            <p className="text-xs text-slate-400">YOUR RESEARCH SPACE</p>
            <h1 className="text-lg font-semibold">Read. Ask. Understand.</h1>
          </div>
          <button className="btn btn-secondary btn-md" onClick={handleNewChat}>
            Add a source
          </button>
        </div>
        {error && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-xl bg-red-500/10 p-3 text-sm text-red-200"
          >
            <span>{error}</span>
            <button className="underline" onClick={() => void fetchChats()}>
              Retry
            </button>
          </div>
        )}
        <div className="flex flex-1 min-h-0 min-w-0 overflow-hidden lg:rounded-2xl lg:border lg:border-white/10">
          {/* Document Viewer:
            - Desktop: visible flex-1
            - Mobile: visible only if mobileView === 'document' */}
          <div
            className={`flex-1 min-w-0 h-full overflow-hidden ${
              mobileView === "document" ? "flex" : "hidden lg:flex"
            }`}
          >
            <DocumentViewer
              key={activeChatId || "empty-workspace"}
              chatId={activeChatId}
              documentTitle={documentName}
              files={
                activeChatId && loadedChatId === activeChatId
                  ? documentFiles
                  : []
              }
              isLoading={Boolean(activeChatId && loadedChatId !== activeChatId)}
              citation={citation}
              onAddSource={handleNewChat}
            />
          </div>

          {/* AI Chat Workspace:
            - Desktop: fixed/flex side panel (w-[420px] to w-[480px])
            - Mobile: visible only if mobileView === 'chat' (w-full) */}
          <div
            className={`h-full overflow-hidden lg:w-[440px] xl:w-[480px] shrink-0 ${
              mobileView === "chat"
                ? "w-full flex lg:w-[400px] xl:w-[460px]"
                : "hidden lg:flex"
            }`}
          >
            <ChatPanel
              key={activeChatId || "empty-chat"}
              chatId={activeChatId}
              onOpenUploadModal={handleOpenUploadModal}
              onJumpToPage={handleJumpToPage}
            />
          </div>
        </div>
      </main>

      {/* Multimodal Upload & Extraction Modal */}
      {isUploadModalOpen && (
        <UploadModal
          key={uploadModalTab}
          isOpen={isUploadModalOpen}
          initialTab={uploadModalTab}
          onClose={() => setIsUploadModalOpen(false)}
          onUploadSuccess={handleUploadSuccess}
        />
      )}

      {/* Stripe Pricing & Subscription Modal */}
      {isPricingModalOpen && (
        <PricingModal
          isOpen={isPricingModalOpen}
          onClose={() => setIsPricingModalOpen(false)}
        />
      )}
    </div>
  );
}

export default WorkspacePage;
