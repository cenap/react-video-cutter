export interface CutInterval {
  /** Unique identifier for the cut */
  id: string;
  /** Cut start time in milliseconds */
  startMs: number;
  /** Cut end time in milliseconds */
  endMs: number;
}

export interface VideoCutterHandle {
  /** Get all current cuts */
  getCuts: () => CutInterval[];
  /** Replace all cuts */
  setCuts: (cuts: CutInterval[]) => void;
  /** Add one or more cuts */
  addCut: (...cuts: CutInterval[]) => void;
  /** Remove a cut by ID */
  removeCut: (id: string) => void;
  /** Remove all cuts */
  clearCuts: () => void;
  /** Undo the last cut operation */
  undo: () => void;
  /** Redo a previously undone cut operation */
  redo: () => void;
  /** Whether undo is available */
  canUndo: () => boolean;
  /** Whether redo is available */
  canRedo: () => boolean;
}

export interface VideoCutterProps {
  /** URL to the MP4 video source */
  src: string;
  /** Callback fired whenever cuts change */
  onCutsChange?: (cuts: CutInterval[]) => void;
  /** Locale for UI translations (default: "en") */
  locale?: string;
  /**
   * Snap interval in milliseconds. When > 0, marker positions
   * (from clicks, drags, and keyboard shortcuts) are rounded to
   * the nearest multiple of this value. Default: 0 (no snap).
   */
  snapInterval?: number;
  /**
   * When true, shows a built-in "Export cuts as JSON" section
   * inside the component. Default: false.
   */
  showExport?: boolean;
  /**
   * When true, applies dark mode styling. Default: false (light mode).
   */
  darkMode?: boolean;
  /**
   * When true, shows undo/redo buttons inside the component.
   * Default: false.
   */
  showUndoRedo?: boolean;
  /**
   * Custom label for the undo button. When not provided, falls back
   * to the translated default (e.g. "↩ Undo").
   */
  undoLabel?: string;
  /**
   * Custom label for the redo button. When not provided, falls back
   * to the translated default (e.g. "↪ Redo").
   */
  redoLabel?: string;
}
