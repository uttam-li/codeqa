import { useState, useEffect, useRef, useCallback } from "react";
import { apiClient, type Codebase, extractErrorMessage } from "@/lib/api";

export function useIngestion() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [codebase, setCodebase] = useState<Codebase | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const startPolling = useCallback(
    (id: string) => {
      stopPolling();
      pollRef.current = setInterval(async () => {
        try {
          const status = await apiClient.getCodebaseStatus(id);
          if (status.status === "ready" || status.status === "error") {
            stopPolling();
            const full = await apiClient.getCodebase(id);
            setCodebase(full);
            setLoading(false);
          }
        } catch {
          stopPolling();
          setLoading(false);
          setError("Failed to check ingestion status");
        }
      }, 2000);
    },
    [stopPolling]
  );

  const ingestZip = useCallback(
    async (file: File) => {
      setLoading(true);
      setError(null);
      setCodebase(null);
      try {
        const cb = await apiClient.ingestZip(file);
        setCodebase(cb);
        startPolling(cb.id);
      } catch (err) {
        setLoading(false);
        setError(extractErrorMessage(err));
      }
    },
    [startPolling]
  );

  const ingestGithub = useCallback(
    async (url: string) => {
      setLoading(true);
      setError(null);
      setCodebase(null);
      try {
        const cb = await apiClient.ingestGithub(url);
        setCodebase(cb);
        startPolling(cb.id);
      } catch (err) {
        setLoading(false);
        setError(extractErrorMessage(err));
      }
    },
    [startPolling]
  );

  useEffect(() => () => stopPolling(), [stopPolling]);

  return { loading, error, codebase, ingestZip, ingestGithub };
}