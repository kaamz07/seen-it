"use client";

import { useCallback, useReducer, useRef } from "react";
import type {
  ProductInfo,
  SearchEvent,
  SearchRequest,
  SearchResult,
  StepId,
  Understanding,
  Verdict,
  VideoMatch,
} from "@/lib/contract";
import { fetchChip, SearchError, streamSearch } from "./api";

export type StepStatus = "pending" | "start" | "done";
export type ErrorKind = SearchError["code"];

export interface Query {
  /** What the person typed or the chip's query. */
  text: string | null;
  imagePreviewUrl: string | null;
  chipId: string | null;
  request: SearchRequest | null;
}

export interface SearchState {
  phase: "idle" | "loading" | "done" | "error";
  /** "chip" loads have no pipeline steps to show. */
  mode: "chip" | "live";
  query: Query;
  steps: Partial<Record<StepId, StepStatus>>;
  understanding: Understanding | null;
  /** True once the results event (or a chip result) has arrived. */
  hasResults: boolean;
  pinned: VideoMatch | null;
  matches: VideoMatch[];
  verdict: Verdict | null;
  product: ProductInfo | null;
  error: { kind: ErrorKind; message: string | null } | null;
}

const emptyQuery: Query = { text: null, imagePreviewUrl: null, chipId: null, request: null };

export const initialState: SearchState = {
  phase: "idle",
  mode: "live",
  query: emptyQuery,
  steps: {},
  understanding: null,
  hasResults: false,
  pinned: null,
  matches: [],
  verdict: null,
  product: null,
  error: null,
};

type Action =
  | { type: "start"; mode: "chip" | "live"; query: Query }
  | { type: "event"; event: SearchEvent }
  | { type: "result"; result: SearchResult }
  | { type: "fail"; kind: ErrorKind; message: string | null }
  | { type: "reset" };

function fromResult(state: SearchState, r: SearchResult): SearchState {
  return {
    ...state,
    phase: "done",
    understanding: r.understanding,
    hasResults: true,
    pinned: r.pinned,
    matches: r.matches,
    verdict: r.verdict,
    product: r.product ?? null,
    error: null,
  };
}

function reducer(state: SearchState, action: Action): SearchState {
  switch (action.type) {
    case "reset":
      return initialState;
    case "start":
      return { ...initialState, phase: "loading", mode: action.mode, query: action.query };
    case "result":
      return fromResult(state, action.result);
    case "fail":
      return { ...state, phase: "error", error: { kind: action.kind, message: action.message } };
    case "event": {
      const e = action.event;
      switch (e.type) {
        case "step":
          return { ...state, steps: { ...state.steps, [e.step]: e.status } };
        case "understanding":
          return { ...state, understanding: e.understanding };
        case "results":
          return { ...state, hasResults: true, pinned: e.pinned, matches: e.matches };
        case "product":
          return { ...state, product: e.product };
        case "verdict":
          return { ...state, verdict: e.verdict };
        case "done":
          return fromResult(state, e.result);
        case "error":
          return { ...state, phase: "error", error: { kind: e.code, message: e.message } };
      }
    }
  }
}

export function useSearch() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const abortRef = useRef<AbortController | null>(null);
  const lastRef = useRef<(() => void) | null>(null);

  const begin = () => {
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    return ac;
  };

  const runChip = useCallback((chipId: string, text: string) => {
    const go = () => {
      const ac = begin();
      dispatch({ type: "start", mode: "chip", query: { ...emptyQuery, text, chipId } });
      fetchChip(chipId, ac.signal).then(
        (result) => !ac.signal.aborted && dispatch({ type: "result", result }),
        (err) => {
          if (ac.signal.aborted) return;
          dispatch({ type: "fail", kind: err instanceof SearchError ? err.code : "internal", message: null });
        },
      );
    };
    lastRef.current = go;
    go();
  }, []);

  const runLive = useCallback((request: SearchRequest, imagePreviewUrl: string | null = null) => {
    const go = () => {
      const ac = begin();
      dispatch({
        type: "start",
        mode: "live",
        query: { text: request.text ?? null, imagePreviewUrl, chipId: null, request },
      });
      streamSearch(request, (event) => !ac.signal.aborted && dispatch({ type: "event", event }), ac.signal).catch(
        (err) => {
          if (ac.signal.aborted) return;
          dispatch({ type: "fail", kind: err instanceof SearchError ? err.code : "internal", message: null });
        },
      );
    };
    lastRef.current = go;
    go();
  }, []);

  const retry = useCallback(() => lastRef.current?.(), []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    lastRef.current = null;
    dispatch({ type: "reset" });
  }, []);

  return { state, runChip, runLive, retry, reset };
}
