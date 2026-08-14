import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export interface SelectedRssArticle {
  title: string;
  url: string;
  content: string;
  publishedAt?: string | null;
  sourceTitle?: string;
  selectedAt: string;
}

export interface DraftArticleState {
  articleId?: string;
  articleSlug?: string;
  articleStatus?: "draft" | "published";
  publishedAt?: string | null;
  editingMode?: "news" | "deep_dive" | "convert_to_deep_dive";
  sourceTitle: string;
  sourceUrl: string;
  thaiTitle: string;
  thaiSummary?: string;
  thaiContent: string;
  tags?: string[];
  categorySlug?: string;
  imageUrl: string | null;
  audioUrl: string | null;
  authorName?: string;
  seoTitle?: string;
  metaDescription?: string;
  contentType?: "news" | "deep_dive";
  contentFormat?: "plain" | "markdown";
  createdAt: string;
}

interface EditorialWorkspaceContextValue {
  selectedArticle: SelectedRssArticle | null;
  setSelectedArticle: (article: SelectedRssArticle | null) => void;
  draftArticle: DraftArticleState | null;
  setDraftArticle: (article: DraftArticleState | null) => void;
}

const EditorialWorkspaceContext = createContext<EditorialWorkspaceContextValue | null>(null);
const SELECTED_ARTICLE_STORAGE_KEY = "agent2day:selected-rss-article";
const DRAFT_ARTICLE_STORAGE_KEY = "agent2day:draft-article";

function readSessionJson<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  const raw = window.sessionStorage.getItem(key);
  if (!raw) return null;

  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function EditorialWorkspaceProvider({ children }: { children: ReactNode }) {
  const [selectedArticle, setSelectedArticleState] = useState<SelectedRssArticle | null>(() =>
    readSessionJson<SelectedRssArticle>(SELECTED_ARTICLE_STORAGE_KEY),
  );
  const [draftArticle, setDraftArticleState] = useState<DraftArticleState | null>(() =>
    readSessionJson<DraftArticleState>(DRAFT_ARTICLE_STORAGE_KEY),
  );

  const writeSessionJson = (key: string, value: unknown | null) => {
    if (typeof window === "undefined") return null;
    if (!value) {
      window.sessionStorage.removeItem(key);
      return null;
    }

    window.sessionStorage.setItem(key, JSON.stringify(value));
    return null;
  };

  useEffect(() => {
    writeSessionJson(SELECTED_ARTICLE_STORAGE_KEY, selectedArticle);
  }, [selectedArticle]);

  useEffect(() => {
    writeSessionJson(DRAFT_ARTICLE_STORAGE_KEY, draftArticle);
  }, [draftArticle]);

  const value = useMemo(
    () => ({
      selectedArticle,
      setSelectedArticle: setSelectedArticleState,
      draftArticle,
      setDraftArticle: setDraftArticleState,
    }),
    [selectedArticle, draftArticle],
  );

  return (
    <EditorialWorkspaceContext.Provider value={value}>
      {children}
    </EditorialWorkspaceContext.Provider>
  );
}

export function useEditorialWorkspace() {
  const context = useContext(EditorialWorkspaceContext);
  if (!context) {
    throw new Error("useEditorialWorkspace must be used inside EditorialWorkspaceProvider");
  }

  return context;
}
