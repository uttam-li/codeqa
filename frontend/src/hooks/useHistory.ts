import { useState, useCallback, useEffect } from "react";
import { apiClient, type QAHistory, extractErrorMessage } from "@/lib/api";

interface UseHistoryReturn {
  items: QAHistory[];
  loading: boolean;
  error: string | null;
  search: string;
  setSearch: (v: string) => void;
  activeTag: string | null;
  setActiveTag: (tag: string | null) => void;
  /** All unique tags across current history items */
  allTags: string[];
  deleteItem: (qa_id: string) => Promise<void>;
  refresh: () => Promise<void>;
}

export function useHistory(codebase_id: string): UseHistoryReturn {
  const [items, setItems] = useState<QAHistory[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [activeTag, setActiveTag] = useState<string | null>(null);

  const fetchHistory = useCallback(async () => {
    if (!codebase_id) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.getHistory(
        codebase_id,
        search || undefined,
        activeTag || undefined
      );
      setItems(data);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [codebase_id, search, activeTag]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const deleteItem = useCallback(async (qa_id: string) => {
    try {
      await apiClient.deleteHistoryItem(qa_id);
      setItems((prev) => prev.filter((i) => i.id !== qa_id));
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }, []);

  // Collect all unique tags from the unfiltered items for the tag filter bar.
  // We derive this from `items` after fetch so it reflects what's actually stored.
  const allTags = Array.from(
    new Set(items.flatMap((item) => item.tags ?? []))
  ).sort();

  return {
    items,
    loading,
    error,
    search,
    setSearch,
    activeTag,
    setActiveTag,
    allTags,
    deleteItem,
    refresh: fetchHistory,
  };
}