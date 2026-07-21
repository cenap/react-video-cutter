import {
  forwardRef,
  useRef,
  useState,
  useImperativeHandle,
  useCallback,
  useEffect,
  useMemo,
  type MouseEvent as ReactMouseEvent,
} from "react";
import type { CutInterval, VideoCutterHandle, VideoCutterProps } from "./types";
import { useTranslation } from "./i18n";

/* ── helpers ────────────────────────────────────────────── */

let idCounter = 0;
function generateId(): string {
  idCounter += 1;
  return `cut_${Date.now()}_${idCounter}`;
}

/** Round a time value to the nearest snap interval (0 = no snap) */
function snapTo(value: number, interval: number): number {
  if (interval <= 0) return value;
  return Math.round(value / interval) * interval;
}

function formatTime(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  const millis = Math.floor(ms % 1000);
  return `${min}:${String(sec).padStart(2, "0")}.${String(millis).padStart(3, "0")}`;
}

/**
 * Merge overlapping or adjacent cuts into the fewest non-overlapping
 * intervals. Sorts by startMs, then merges any cut whose startMs is
 * ? the previous cut's endMs (overlap or touching).
 */
function mergeCuts(cuts: CutInterval[]): CutInterval[] {
  if (cuts.length <= 1) return cuts;

  const sorted = [...cuts].sort((a, b) => a.startMs - b.startMs);
  const merged: CutInterval[] = [];

  let current: CutInterval = sorted[0];

  for (let i = 1; i < sorted.length; i++) {
    const next = sorted[i];
    if (next.startMs <= current.endMs) {
      // Overlap or adjacent — extend the current cut
      current = {
        ...current,
        endMs: Math.max(current.endMs, next.endMs),
      };
    } else {
      merged.push(current);
      current = next;
    }
  }
  merged.push(current);

  return merged;
}

/* ── component ──────────────────────────────────────────── */

const VideoCutter = forwardRef<VideoCutterHandle, VideoCutterProps>(
  (
    {
      src,
      onCutsChange,
      locale = "en",
      snapInterval = 0,
      showExport = false,
      showUndoRedo = false,
      undoLabel,
      redoLabel,
      darkMode = false,
    },
    ref,
  ) => {
    const { t, isRtl } = useTranslation(locale);

    /* ── theme ─────────────────────────────────────────── */
    const th = useMemo(
      () =>
        darkMode
          ? {
              container:
                "bg-gray-900 border-gray-800 shadow-2xl",
              videoBg: "bg-black",
              track: "bg-gray-800",
              timeLabelRow: "text-gray-500",
              selectionDuration: "text-blue-400",
              markerReadoutLabel: "text-gray-400",
              markerReadoutValue: "text-gray-200",
              btnMark:
                "bg-gray-800 hover:bg-gray-700 text-gray-300 hover:text-white border-gray-700",
              btnClear:
                "bg-gray-800 hover:bg-gray-700 text-gray-400 hover:text-gray-200 border-gray-700",
              btnClearAll:
                "text-red-400 hover:text-red-300 hover:bg-red-900/30",
              headingText: "text-gray-400",
              cutItem:
                "bg-gray-800/50 border-gray-700/50 hover:border-gray-600/50",
              cutItemText: "text-gray-300",
              cutItemDim: "text-gray-500",
              cutItemRemove:
                "text-gray-600 hover:text-red-400 hover:bg-red-900/20",
              kbd: "bg-gray-800 border-gray-700",
              kbdText: "text-gray-500",
              exportPanel: "bg-gray-800/70 border-gray-700",
              exportJsonText: "text-gray-300",
              btnUndo:
                "bg-gray-800 hover:bg-gray-700 text-gray-300 hover:text-white border-gray-700",
              btnUndoDisabled:
                "bg-gray-800/50 text-gray-600 border-gray-700/50",
            }
          : {
              container:
                "bg-white border-gray-200 shadow-xl",
              videoBg: "bg-gray-100",
              track: "bg-gray-100",
              timeLabelRow: "text-gray-400",
              selectionDuration: "text-blue-600",
              markerReadoutLabel: "text-gray-500",
              markerReadoutValue: "text-gray-800",
              btnMark:
                "bg-gray-100 hover:bg-gray-200 text-gray-600 hover:text-gray-900 border-gray-300",
              btnClear:
                "bg-gray-100 hover:bg-gray-200 text-gray-500 hover:text-gray-700 border-gray-300",
              btnClearAll:
                "text-red-500 hover:text-red-600 hover:bg-red-50",
              headingText: "text-gray-500",
              cutItem:
                "bg-gray-50 border-gray-200 hover:border-gray-300",
              cutItemText: "text-gray-700",
              cutItemDim: "text-gray-400",
              cutItemRemove:
                "text-gray-400 hover:text-red-500 hover:bg-red-50",
              kbd: "bg-gray-100 border-gray-300",
              kbdText: "text-gray-400",
              exportPanel: "bg-gray-50 border-gray-200",
              exportJsonText: "text-gray-700",
              btnUndo:
                "bg-gray-100 hover:bg-gray-200 text-gray-600 hover:text-gray-900 border-gray-300",
              btnUndoDisabled:
                "bg-gray-100/50 text-gray-300 border-gray-200",
            },
      [darkMode],
    );

    /* ── refs ─────────────────────────────────────────── */
    const videoRef = useRef<HTMLVideoElement>(null);
    const trackRef = useRef<HTMLDivElement>(null);
    const cutsRef = useRef<CutInterval[]>([]);
    const lastAutoSeek = useRef(0);
    const dragTarget = useRef<"start" | "end" | null>(null);
    /* Suppress synthesized click after a touch interaction */
    const touchHandledRef = useRef(false);

    /* ── undo / redo refs ──────────────────────────────── */
    const historyStack = useRef<CutInterval[][]>([[]]);
    const historyIdx = useRef(0);

    /* ── state ──────────────────────────────────────────── */
    const [cuts, setCuts] = useState<CutInterval[]>([]);
    const [markerStart, setMarkerStart] = useState<number | null>(null);
    const [markerEnd, setMarkerEnd] = useState<number | null>(null);
    const [durationMs, setDurationMs] = useState(0);
    const [currentTimeMs, setCurrentTimeMs] = useState(0);
    const [exportJson, setExportJson] = useState<string | null>(null);
    const [undoEnabled, setUndoEnabled] = useState(false);
    const [redoEnabled, setRedoEnabled] = useState(false);

    const updateUndoRedoState = useCallback(() => {
      setUndoEnabled(historyIdx.current > 0);
      setRedoEnabled(historyIdx.current < historyStack.current.length - 1);
    }, []);

    /* keep ref in sync so event-handler closures see latest cuts */
    cutsRef.current = cuts;

    /* notify parent */
    useEffect(() => {
      onCutsChange?.(cuts);
    }, [cuts, onCutsChange]);

    /* ── undo / redo ───────────────────────────────── */
    const commitCuts = useCallback(
      (
        updater:
          | CutInterval[]
          | ((prev: CutInterval[]) => CutInterval[]),
      ) => {
        const next =
          typeof updater === "function"
            ? updater(cutsRef.current)
            : updater;
        // Merge overlapping / adjacent cuts so the list is always clean
        const merged = mergeCuts(next);
        // Sync ref immediately so subsequent batched mutations see the latest state
        cutsRef.current = merged;

        historyStack.current = historyStack.current.slice(
          0,
          historyIdx.current + 1,
        );
        historyStack.current.push(merged);
        historyIdx.current = historyStack.current.length - 1;
        setCuts(merged);
        updateUndoRedoState();
      },
      [updateUndoRedoState],
    );

    const undo = useCallback(() => {
      if (historyIdx.current > 0) {
        historyIdx.current -= 1;
        setCuts(historyStack.current[historyIdx.current]);
        updateUndoRedoState();
      }
    }, [updateUndoRedoState]);

    const redo = useCallback(() => {
      if (historyIdx.current < historyStack.current.length - 1) {
        historyIdx.current += 1;
        setCuts(historyStack.current[historyIdx.current]);
        updateUndoRedoState();
      }
    }, [updateUndoRedoState]);

    const canUndo = useCallback(() => historyIdx.current > 0, []);
    const canRedo = useCallback(
      () => historyIdx.current < historyStack.current.length - 1,
      [],
    );

    /* ── imperative handle ─────────────────────────────── */
    useImperativeHandle(
      ref,
      () => ({
        getCuts: () => cutsRef.current,
        setCuts: (next) => commitCuts(next),
        addCut: (...next) =>
          commitCuts((prev) => [...prev, ...next]),
        removeCut: (id) =>
          commitCuts((prev) => prev.filter((c) => c.id !== id)),
        clearCuts: () => commitCuts([]),
        undo,
        redo,
        canUndo,
        canRedo,
      }),
      [],
    );

    /* ── video callbacks ────────────────────────────────── */
    const handleLoadedMetadata = useCallback(() => {
      const el = videoRef.current;
      if (el && Number.isFinite(el.duration)) {
        setDurationMs(el.duration * 1000);
      }
    }, []);

    // Deps intentionally empty — stable refs (videoRef, cutsRef, lastAutoSeek) are used.
    const handleTimeUpdate = useCallback(() => {
      const el = videoRef.current;
      if (!el) return;

      // Don't auto-skip while the user is manually scrubbing the seek bar
      if (el.seeking) return;

      const nowMs = el.currentTime * 1000;
      setCurrentTimeMs(nowMs);

      /* auto-skip cut intervals during playback */
      if (Date.now() - lastAutoSeek.current > 100) {
        const hit = cutsRef.current.find(
          (c) => nowMs >= c.startMs && nowMs < c.endMs,
        );
        if (hit) {
          lastAutoSeek.current = Date.now();
          el.currentTime = hit.endMs / 1000;
        }
      }
    }, []);

    /* ── marker helpers ──────────────────────────────────── */
    const timeFromClientX = (clientX: number): number => {
      if (!trackRef.current || durationMs === 0) return 0;
      const rect = trackRef.current.getBoundingClientRect();
      const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
      const ratio = isRtl ? 1 - x / rect.width : x / rect.width;
      return snapTo(ratio * durationMs, snapInterval);
    };

    const setMarkerFromCurrent = (target: "start" | "end") => {
      const el = videoRef.current;
      if (!el) return;
      const t = snapTo(el.currentTime * 1000, snapInterval);
      if (target === "start") setMarkerStart(t);
      else setMarkerEnd(t);
    };

    const clearMarkers = () => {
      setMarkerStart(null);
      setMarkerEnd(null);
    };

    /* ── track click (place markers) ────────────────────── */
    const placeMarkerAtClientX = useCallback((clientX: number) => {
      if (durationMs === 0) return;
      const t = timeFromClientX(clientX);

      if (markerStart === null) {
        setMarkerStart(t);
      } else if (markerEnd === null) {
        if (t < markerStart) {
          setMarkerEnd(markerStart);
          setMarkerStart(t);
        } else {
          setMarkerEnd(t);
        }
      } else {
        setMarkerStart(t);
        setMarkerEnd(null);
      }
    }, [markerStart, markerEnd, durationMs, snapInterval]);

    /* ── track click (place markers) ────────────────────── */
    const handleTrackClick = (e: ReactMouseEvent<HTMLDivElement>) => {
      if (durationMs === 0) return;
      // Ignore synthesized click after a touch interaction
      if (touchHandledRef.current) {
        touchHandledRef.current = false;
        return;
      }
      if (e.target !== trackRef.current) return;
      placeMarkerAtClientX(e.clientX);
    };

    /* ── drag handles ──────────────────────────────────── */
    const handleMarkerMouseDown =
      (target: "start" | "end") => (e: ReactMouseEvent) => {
        e.stopPropagation();
        dragTarget.current = target;
      };

    const updateMarkerFromClientX = useCallback((clientX: number) => {
      if (!dragTarget.current || durationMs === 0) return;
      const t = timeFromClientX(clientX);

      if (dragTarget.current === "start") {
        const end = markerEnd ?? durationMs;
        setMarkerStart(Math.min(t, end));
      } else {
        const start = markerStart ?? 0;
        setMarkerEnd(Math.max(t, start));
      }
    }, [markerEnd, markerStart, durationMs, snapInterval]);

    const handleTrackMouseMove = (e: ReactMouseEvent<HTMLDivElement>) => {
      updateMarkerFromClientX(e.clientX);
    };

    const stopDrag = useCallback(() => {
      dragTarget.current = null;
    }, []);

    /* ── touch event handlers ──────────────────────────── */
    const handleMarkerTouchStart =
      (target: "start" | "end") =>
      (e: React.TouchEvent<HTMLDivElement>) => {
        e.preventDefault();
        // Guard against synthesized click in case preventDefault
        // doesn't suppress it in some browser
        touchHandledRef.current = true;
        dragTarget.current = target;
      };

    const handleTrackTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
      e.preventDefault();
      const touch = e.touches[0];
      if (touch) {
        updateMarkerFromClientX(touch.clientX);
      }
    };

    const handleTrackTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
      const touch = e.changedTouches[0];
      // If no drag was in progress, treat as a tap to place a marker
      if (!dragTarget.current && touch && e.target === trackRef.current) {
        touchHandledRef.current = true;
        placeMarkerAtClientX(touch.clientX);
      }
      stopDrag();
    };

    const handleTrackTouchCancel = () => {
      stopDrag();
    };

    /* ── keyboard shortcuts ──────────────────────────────── */
    const handleKeyDown = useCallback((e: KeyboardEvent) => {
      const key = e.key;

      switch (key) {
        case "i":
        case "I":
          e.preventDefault();
          setMarkerFromCurrent("start");
          break;
        case "o":
        case "O":
          e.preventDefault();
          setMarkerFromCurrent("end");
          break;
        case "k":
        case "K": {
          e.preventDefault();
          /* only trigger if both markers are set */
          const mS = markerStart;
          const mE = markerEnd;
          if (mS !== null && mE !== null) {
            keepSelectedInternal(mS, mE);
          }
          break;
        }
        case "d":
        case "D": {
          e.preventDefault();
          const mS = markerStart;
          const mE = markerEnd;
          if (mS !== null && mE !== null) {
            deleteSelectedInternal(mS, mE);
          }
          break;
        }
        case "Escape":
          e.preventDefault();
          clearMarkers();
          break;
        case "y":
        case "Y":
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            redo();
          }
          break;
        case "z":
        case "Z":
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            if (e.shiftKey) {
              redo();
            } else {
              undo();
            }
          }
          break;
        case "Delete":
          if (e.shiftKey) {
            e.preventDefault();
            commitCuts([]);
          }
          break;
      }
    }, [markerStart, markerEnd]);

    useEffect(() => {
      window.addEventListener("keydown", handleKeyDown);
      return () => window.removeEventListener("keydown", handleKeyDown);
    }, [handleKeyDown]);

    /* ── cut actions ──────────────────────────────────────── */
    const keepSelectedInternal = useCallback((startMs: number, endMs: number) => {
      const batch: CutInterval[] = [];
      if (startMs > 0) {
        batch.push({ id: generateId(), startMs: 0, endMs: startMs });
      }
      if (endMs < durationMs) {
        batch.push({ id: generateId(), startMs: endMs, endMs: durationMs });
      }
      if (batch.length > 0) {
        commitCuts((prev) => [...prev, ...batch]);
      }
      clearMarkers();
    }, [durationMs]);

    const keepSelected = () => {
      if (markerStart === null || markerEnd === null || durationMs === 0) return;
      keepSelectedInternal(markerStart, markerEnd);
    };

    const deleteSelectedInternal = useCallback((startMs: number, endMs: number) => {
      commitCuts((prev) => [
        ...prev,
        { id: generateId(), startMs, endMs },
      ]);
      clearMarkers();
    }, []);

    const deleteSelected = () => {
      if (markerStart === null || markerEnd === null) return;
      deleteSelectedInternal(markerStart, markerEnd);
    };

    /* ── derived ────────────────────────────────────────── */
    const toPercent = (ms: number) =>
      durationMs > 0 ? (ms / durationMs) * 100 : 0;

    const hasSelection = markerStart !== null && markerEnd !== null;

    /* RTL flips the CSS `left` / `right` edge */
    const edge = useMemo(() => (isRtl ? "right" : "left"), [isRtl]);

    /* ── export ─────────────────────────────────────────── */
    const handleExport = useCallback(() => {
      setExportJson(JSON.stringify(cutsRef.current, null, 2));
    }, []);

    /* ── render ───────────────────────────────────────── */
    return (
      <div
        className={`w-full max-w-4xl mx-auto rounded-2xl overflow-hidden border ${th.container}`}
        dir={isRtl ? "rtl" : undefined}
      >
        {/* ── Video ─────────────────────────────────── */}
        <div className={`relative ${th.videoBg}`}>
          <video
            ref={videoRef}
            src={src}
            controls
            className="w-full max-h-[70vh] object-contain"
            onLoadedMetadata={handleLoadedMetadata}
            onTimeUpdate={handleTimeUpdate}
            preload="auto"
          />
        </div>

        {/* ── Timeline ──────────────────────────────── */}
        <div className="px-4 pt-4 pb-2 select-none">
          <div
            ref={trackRef}
            data-testid="timeline-track"
            className={`relative h-10 rounded-lg cursor-pointer overflow-hidden touch-none ${th.track}`}
            onClick={handleTrackClick}
            onMouseMove={handleTrackMouseMove}
            onMouseUp={stopDrag}
            onMouseLeave={stopDrag}
            onTouchMove={handleTrackTouchMove}
            onTouchEnd={handleTrackTouchEnd}
            onTouchCancel={handleTrackTouchCancel}
          >
            {/* cut intervals */}
            {cuts.map((cut) => (
              <div
                key={cut.id}
                className="absolute inset-y-0 bg-red-500/40 border-l border-r border-red-500"
                style={{
                  [edge]: `${toPercent(cut.startMs)}%`,
                  width: `${toPercent(cut.endMs - cut.startMs)}%`,
                }}
              />
            ))}

            {/* selected interval */}
            {hasSelection && (
              <div
                className="absolute inset-y-0 bg-blue-500/25 border-l border-r border-blue-400"
                style={{
                  [edge]: `${toPercent(markerStart)}%`,
                  width: `${toPercent(markerEnd - markerStart)}%`,
                }}
              />
            )}

            {/* current-time indicator */}
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-yellow-400 z-30 pointer-events-none shadow-[0_0_8px_rgba(250,204,21,0.7)]"
              style={{ [edge]: `${toPercent(currentTimeMs)}%` }}
            />

            {/* start marker handle */}
            {markerStart !== null && (
              <div
                data-testid="marker-start"
                className="absolute inset-y-0 z-20 flex items-center justify-center cursor-ew-resize group/marker"
                style={{
                  [edge]: `${toPercent(markerStart)}%`,
                  width: "14px",
                  transform: "translateX(-50%)",
                }}
                onMouseDown={handleMarkerMouseDown("start")}
                onTouchStart={handleMarkerTouchStart("start")}
              >
                <div className="w-1.5 h-8 rounded-full bg-blue-400 shadow-[0_0_6px_rgba(96,165,250,0.6)] group-hover/marker:bg-blue-300 transition-colors" />
              </div>
            )}

            {/* end marker handle */}
            {markerEnd !== null && (
              <div
                data-testid="marker-end"
                className="absolute inset-y-0 z-20 flex items-center justify-center cursor-ew-resize group/marker"
                style={{
                  [edge]: `${toPercent(markerEnd)}%`,
                  width: "14px",
                  transform: "translateX(-50%)",
                }}
                onMouseDown={handleMarkerMouseDown("end")}
                onTouchStart={handleMarkerTouchStart("end")}
              >
                <div className="w-1.5 h-8 rounded-full bg-blue-400 shadow-[0_0_6px_rgba(96,165,250,0.6)] group-hover/marker:bg-blue-300 transition-colors" />
              </div>
            )}
          </div>

          {/* time labels */}
          <div className={`flex justify-between mt-1 text-xs ${th.timeLabelRow}`}>
            <span>{formatTime(0)}</span>
            {hasSelection && (
              <span className={`font-medium ${th.selectionDuration}`}>
                {formatTime(markerEnd - markerStart)}
              </span>
            )}
            <span>{formatTime(durationMs)}</span>
          </div>
        </div>

        {/* ── Marker controls ──────────────────────────── */}
        <div className="px-4 pb-3 space-y-3">
          {/* marker readout */}
          <div className="flex items-center gap-4 text-sm">
            <div className="flex items-center gap-1.5">
              <span className="inline-block w-2 h-2 rounded-full bg-blue-400" />
              <span className={th.markerReadoutLabel}>
                {t('markerStart')}{" "}
                <span className={`font-mono text-xs ${th.markerReadoutValue}`}>
                  {markerStart !== null ? formatTime(markerStart) : "—"}
                </span>
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="inline-block w-2 h-2 rounded-full bg-blue-400" />
              <span className={th.markerReadoutLabel}>
                {t('markerEnd')}{" "}
                <span className={`font-mono text-xs ${th.markerReadoutValue}`}>
                  {markerEnd !== null ? formatTime(markerEnd) : "—"}
                </span>
              </span>
            </div>
          </div>

          {/* quick-mark buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setMarkerFromCurrent("start")}
              disabled={!videoRef.current}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg disabled:opacity-40 disabled:cursor-not-allowed transition-colors border ${th.btnMark}`}
            >
              {t('setStartAtCurrent')}
            </button>
            <button
              onClick={() => setMarkerFromCurrent("end")}
              disabled={!videoRef.current}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg disabled:opacity-40 disabled:cursor-not-allowed transition-colors border ${th.btnMark}`}
            >
              {t('setEndAtCurrent')}
            </button>
            {(markerStart !== null || markerEnd !== null) && (
              <button
                onClick={clearMarkers}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors border ${th.btnClear}`}
              >
                {t('clearMarkers')}
              </button>
            )}
          </div>

          {/* cut action buttons */}
          {hasSelection && (
            <div className="flex items-center gap-3 pt-1">
              <button
                onClick={keepSelected}
                className="flex-1 px-4 py-2.5 text-sm font-semibold rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white shadow-lg shadow-emerald-900/40 hover:shadow-emerald-800/50 transition-all duration-200 active:scale-[0.98]"
              >
                ✂️ Keep Selected
              </button>
              <button
                onClick={deleteSelected}
                className="flex-1 px-4 py-2.5 text-sm font-semibold rounded-xl bg-gradient-to-r from-red-600 to-red-500 hover:from-red-500 hover:to-red-400 text-white shadow-lg shadow-red-900/40 hover:shadow-red-800/50 transition-all duration-200 active:scale-[0.98]"
              >
                {t('deleteSelected')}
              </button>
            </div>
          )}
        </div>

        {/* ── Keyboard shortcuts hint ──────────────────── */}
        <div className="px-4 pb-3">
          <div className={`flex flex-wrap gap-1.5 text-[10px] ${th.kbdText}`}>
            <kbd className={`px-1.5 py-0.5 rounded border font-mono ${th.kbd}`}>I</kbd>
            <span className="mr-1">{t('keyboardMarkStart')}</span>
            <kbd className={`px-1.5 py-0.5 rounded border font-mono ${th.kbd}`}>O</kbd>
            <span className="mr-1">{t('keyboardMarkEnd')}</span>
            <kbd className={`px-1.5 py-0.5 rounded border font-mono ${th.kbd}`}>K</kbd>
            <span className="mr-1">{t('keyboardKeep')}</span>
            <kbd className={`px-1.5 py-0.5 rounded border font-mono ${th.kbd}`}>D</kbd>
            <span className="mr-1">{t('keyboardDelete')}</span>
            <kbd className={`px-1.5 py-0.5 rounded border font-mono ${th.kbd}`}>Esc</kbd>
            <span className="mr-1">{t('keyboardClearMarkers')}</span>
            <kbd className={`px-1.5 py-0.5 rounded border font-mono ${th.kbd}`}>⌘Z</kbd>
            <span className="mr-1">{t('keyboardUndo')}</span>
            <kbd className={`px-1.5 py-0.5 rounded border font-mono ${th.kbd}`}>⇧⌘Z</kbd>
            <span className="mr-1">/</span>
            <kbd className={`px-1.5 py-0.5 rounded border font-mono ${th.kbd}`}>⌘Y</kbd>
            <span className="mr-1">{t('keyboardRedo')}</span>
            <kbd className={`px-1.5 py-0.5 rounded border font-mono ${th.kbd}`}>⇧⌫</kbd>
            <span>{t('keyboardClearAllCuts')}</span>
          </div>
        </div>

        {/* ── Undo / Redo buttons ──────────────────────── */}
        {showUndoRedo && (
          <div className="px-4 pb-3 flex items-center gap-2 flex-wrap">
            <button
              onClick={undo}
              disabled={!undoEnabled}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border disabled:cursor-not-allowed transition-all duration-150 ${
                undoEnabled
                  ? `${th.btnUndo} active:scale-[0.95]`
                  : `opacity-40 ${th.btnUndoDisabled}`
              }`}
            >
              {undoLabel ?? t('undoBtn')}
            </button>
            <kbd className={`px-1 py-0.5 rounded border font-mono text-[10px] ${th.kbd}`}>⌘Z</kbd>
            <button
              onClick={redo}
              disabled={!redoEnabled}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border disabled:cursor-not-allowed transition-all duration-150 ${
                redoEnabled
                  ? `${th.btnUndo} active:scale-[0.95]`
                  : `opacity-40 ${th.btnUndoDisabled}`
              }`}
            >
              {redoLabel ?? t('redoBtn')}
            </button>
            <span className={`text-[10px] flex items-center gap-1 ${th.kbdText}`}>
              <kbd className={`px-1 py-0.5 rounded border font-mono ${th.kbd}`}>⌘⇧Z</kbd>
              <span>/</span>
              <kbd className={`px-1 py-0.5 rounded border font-mono ${th.kbd}`}>⌘Y</kbd>
            </span>
          </div>
        )}

        {/* ── Cuts list ────────────────────────────────── */}
        {cuts.length > 0 && (
          <div className="px-4 pb-4">
            <div className="flex items-center justify-between mb-2">
              <h3 className={`text-xs font-semibold uppercase tracking-wider ${th.headingText}`}>
                {t('scheduledCuts', { count: cuts.length })}
              </h3>
              <button
                onClick={() => commitCuts([])}
                className={`text-xs transition-colors px-2 py-1 rounded ${th.btnClearAll}`}
              >
                {t('clearAll')}
              </button>
            </div>
            <div className="cuts-list max-h-36 overflow-y-auto space-y-1">
              {[...cuts]
                .sort((a, b) => a.startMs - b.startMs)
                .map((cut, i) => (
                  <div
                    key={cut.id}
                    className={`flex items-center justify-between rounded-lg px-3 py-2 border transition-colors group cursor-default ${th.cutItem}`}
                  >
                    <span className={`text-xs font-mono ${th.cutItemText}`}>
                      <span className={`mr-1 ${th.cutItemDim}`}>#{i + 1}</span>
                      {formatTime(cut.startMs)} → {formatTime(cut.endMs)}
                      <span className={`ml-2 ${th.cutItemDim}`}>
                        ({formatTime(cut.endMs - cut.startMs)})
                      </span>
                    </span>
                    <button
                      onClick={() =>
                        commitCuts((prev) => prev.filter((c) => c.id !== cut.id))
                      }
                      className={`transition-colors opacity-0 group-hover:opacity-100 p-1 rounded ${th.cutItemRemove}`}
                      title="Remove cut"
                    >
                      <svg
                        className="w-4 h-4"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M6 18L18 6M6 6l12 12"
                        />
                      </svg>
                    </button>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* ── Export section ───────────────────────────── */}
        {showExport && (
          <div className="px-4 pb-4 space-y-2">
            <button
              onClick={handleExport}
              disabled={cuts.length === 0}
              className="w-full px-4 py-2 text-sm font-medium rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-lg shadow-indigo-900/40 active:scale-[0.98]"
            >
              {t('exportCuts')}
            </button>
            {exportJson && (
              <div className={`rounded-xl p-3 border ${th.exportPanel}`}>
                <div className="flex items-center justify-between mb-1.5">
                  <h3 className={`text-[10px] font-semibold uppercase tracking-wider ${th.headingText}`}>
                    {t('exportJson')}
                  </h3>
                  <button
                    onClick={() => navigator.clipboard.writeText(exportJson)}
                    className="text-[11px] text-indigo-400 hover:text-indigo-300 transition-colors"
                  >
                    {t('copyClipboard')}
                  </button>
                </div>
                <pre className={`text-[11px] font-mono whitespace-pre-wrap overflow-x-auto max-h-40 ${th.exportJsonText}`}>
                  {exportJson}
                </pre>
              </div>
            )}
          </div>
        )}
      </div>
    );
  },
);

VideoCutter.displayName = "VideoCutter";

export default VideoCutter;
