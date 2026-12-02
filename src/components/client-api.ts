import type { PublicQuestion, Reveal } from "@/lib/types";

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function post<T>(url: string, body: unknown, retries = 1): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new ApiError(data.error ?? "משהו השתבש", res.status);
      return data as T;
    } catch (e) {
      lastErr = e;
      if (e instanceof ApiError && e.status < 500) throw e;
      await new Promise((r) => setTimeout(r, 400));
    }
  }
  throw lastErr instanceof ApiError ? lastErr : new ApiError("אין חיבור לשרת. בדקו את האינטרנט ונסו שוב.", 0);
}

export const api = {
  next: (b: { mode: string; seen: string[]; streak: number; last?: string; first?: string; recentCats?: string[]; opening?: boolean }) =>
    post<{ question: PublicQuestion; exhausted: boolean }>("/api/free/next", b),
  reveal: (b: { id: string; guess: string }) => post<{ reveal: Reveal }>("/api/free/reveal", b, 0),
  startRun: (b: { kind: "daily" | "challenge"; set?: string }) =>
    post<{ token: string; kind: "daily" | "challenge"; date?: string; number?: number; set: string; questions: PublicQuestion[] }>("/api/run/start", b),
  answerRun: (b: { token: string; guess: string; name?: string }) =>
    post<{
      reveal: Reveal;
      index: number;
      token: string;
      done: boolean;
      result?: { token: string; payload: { sc: number; e: string; p: number[]; n?: string } };
    }>("/api/run/answer", b, 0),
};
