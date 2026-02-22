import axios, { AxiosError } from "axios";

const BASE_URL = import.meta.env.VITE_API_URL || "/api";

export const api = axios.create({
  baseURL: BASE_URL,
  timeout: 120_000, // 2 min for ingestion/LLM calls
});

// Types

export interface Codebase {
  id: string;
  name: string;
  source_type: "zip" | "github";
  source_url: string | null;
  file_tree: Record<string, unknown> | null;
  status: "processing" | "ready" | "error";
  error_message: string | null;
  total_chunks: number;
  created_at: string;
}

export interface CodebaseStatus {
  id: string;
  status: string;
  total_chunks: number;
  error_message: string | null;
}

export interface Citation {
  file_path: string;
  start_line: number;
  end_line: number;
  snippet: string;
  language: string | null;
}

export interface QueryResponse {
  answer: string;
  citations: Citation[];
  tags: string[];
  qa_id: string;
}

export interface QAHistory {
  id: string;
  codebase_id: string;
  question: string;
  answer: string;
  citations: Citation[];
  tags: string[];
  created_at: string;
}

export interface ServiceHealth {
  status: "healthy" | "unhealthy" | "degraded";
  latency_ms?: number;
  detail?: string;
}

export interface HealthResponse {
  status: "healthy" | "degraded" | "unhealthy";
  backend: ServiceHealth;
  database: ServiceHealth;
  chromadb: ServiceHealth;
  llm: ServiceHealth;
}

export interface RefactorResponse {
  suggestion: string;
  file_path: string;
}

// Error helper 
export function extractErrorMessage(error: unknown): string {
  if (error instanceof AxiosError) {
    return error.response?.data?.detail ?? error.message;
  }
  if (error instanceof Error) return error.message;
  return "An unexpected error occurred";
}

// API calls
export const apiClient = {
  // Codebases
  listCodebases: () => api.get<Codebase[]>("/codebases/").then((r) => r.data),
  getCodebase: (id: string) =>
    api.get<Codebase>(`/codebases/${id}`).then((r) => r.data),
  getCodebaseStatus: (id: string) =>
    api.get<CodebaseStatus>(`/codebases/${id}/status`).then((r) => r.data),
  deleteCodebase: (id: string) => api.delete(`/codebases/${id}`),

  // Ingestion
  ingestZip: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return api
      .post<Codebase>("/ingest/zip", form, {
        headers: { "Content-Type": "multipart/form-data" },
      })
      .then((r) => r.data);
  },
  ingestGithub: (url: string) =>
    api
      .post<Codebase>("/ingest/github", { source_url: url })
      .then((r) => r.data),

  // Query
  queryCodebase: (codebase_id: string, question: string) =>
    api
      .post<QueryResponse>("/query/", { codebase_id, question })
      .then((r) => r.data),
  refactorSnippet: (file_path: string, snippet: string, language?: string) =>
    api
      .post<RefactorResponse>("/query/refactor", { file_path, snippet, language })
      .then((r) => r.data),
  getFileContent: (codebase_id: string, path: string) =>
    api.get(`/codebases/${codebase_id}/file`, { params: { path } }).then((r) => r.data),

  // History
  getHistory: (codebase_id: string, search?: string, tag?: string) => {
    const params: Record<string, string> = {};
    if (search) params.search = search;
    if (tag) params.tag = tag;
    return api
      .get<QAHistory[]>(`/history/${codebase_id}`, { params })
      .then((r) => r.data);
  },
  deleteHistoryItem: (qa_id: string) => api.delete(`/history/${qa_id}`),

  // Health
  getHealth: () => api.get<HealthResponse>("/health/").then((r) => r.data),
};