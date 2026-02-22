import { useState, useCallback, useEffect } from "react";
import {
  apiClient,
  type QueryResponse,
  type QAHistory,
  extractErrorMessage,
} from "@/lib/api";

export function useQuery() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<QueryResponse | null>(null);

  const submitQuery = useCallback(
    async (codebase_id: string, question: string) => {
      if (!question.trim()) return;
      setLoading(true);
      setError(null);
      try {
        const res = await apiClient.queryCodebase(codebase_id, question);
        setResult(res);
        return res;
      } catch (err) {
        setError(extractErrorMessage(err));
        return null;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const clear = useCallback(() => {
    setResult(null);
    setError(null);
  }, []);

  const loadFromHistory = useCallback((item: QAHistory) => {
    setResult({
      answer: item.answer,
      citations: item.citations ?? [],
      tags: item.tags ?? [],
      qa_id: item.id,
    });
  }, []);

  return { loading, error, result, submitQuery, clear, loadFromHistory };
}

export function useHistory(codebase_id: string) {
  const [items, setItems] = useState<QAHistory[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [activeTag, setActiveTag] = useState<string | null>(null);

  const fetchHistory = useCallback(async () => {
    if (!codebase_id) return;
    setLoading(true);
    try {
      const data = await apiClient.getHistory(
        codebase_id,
        search || undefined,
        activeTag || undefined
      );
      setItems(data);
    } catch {
      // Silently fail — history is non-critical
    } finally {
      setLoading(false);
    }
  }, [codebase_id, search, activeTag]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const deleteItem = useCallback(
    async (qa_id: string) => {
      try {
        await apiClient.deleteHistoryItem(qa_id);
        setItems((prev) => prev.filter((i) => i.id !== qa_id));
      } catch(err) {
        console.log(err)
      }
    },
    []
  );

  return {
    items,
    loading,
    search,
    setSearch,
    activeTag,
    setActiveTag,
    deleteItem,
    refresh: fetchHistory,
  };
}

export function useRefactor() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const requestRefactor = useCallback(
    async (file_path: string, snippet: string, language?: string) => {
      setLoading(true);
      setError(null);
      setResult(null);
      try {
        const res = await apiClient.refactorSnippet(file_path, snippet, language);
        setResult(res.suggestion);
      } catch (err) {
        setError(extractErrorMessage(err));
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const clear = useCallback(() => {
    setResult(null);
    setError(null);
  }, []);

  return { loading, result, error, requestRefactor, clear };
}