import { useRef, useState } from "react";
import VideoCutter from "./VideoCutter";
import type { CutInterval, VideoCutterHandle } from "./types";
import { SUPPORTED_LOCALES, LOCALE_LABELS, type Locale } from "./i18n";

const SAMPLE_VIDEO =
  "https://video.blender.org/object-storage/web_videos/6402b77c-b61f-4a06-96ca-c8420a2becf4-480.mp4";

export default function App() {
  const cutterRef = useRef<VideoCutterHandle>(null);
  const [cuts, setCuts] = useState<CutInterval[]>([]);
  const [exportJson, setExportJson] = useState<string>("");
  const [locale, setLocale] = useState<Locale>("en");
  const [darkMode, setDarkMode] = useState(false);

  const handleExport = () => {
    const data = cutterRef.current?.getCuts() ?? [];
    setExportJson(JSON.stringify(data, null, 2));
  };

  return (
    <div className={`min-h-screen py-8 px-4 space-y-6 ${darkMode ? "bg-gray-950" : "bg-gray-50"}`}>
      {/* header */}
      <div className="max-w-4xl mx-auto flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className={`text-2xl font-bold tracking-tight ${darkMode ? "text-white" : "text-gray-900"}`}>
            🎬 React Video Cutter
          </h1>
          <p className={`text-sm mt-1 ${darkMode ? "text-gray-400" : "text-gray-500"}`}>
            Set start/end markers via the timeline or current-time buttons, then
            cut. Cut intervals are skipped during playback.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {/* Dark mode toggle */}
          <button
            onClick={() => setDarkMode((d) => !d)}
            className={`px-3 py-1.5 text-sm rounded-lg border transition-colors cursor-pointer outline-none ${
              darkMode
                ? "bg-gray-800 border-gray-700 text-gray-200 hover:border-gray-500"
                : "bg-white border-gray-300 text-gray-700 hover:border-gray-400"
            }`}
            aria-label="Toggle dark mode"
          >
            {darkMode ? "☀️ Light" : "🌙 Dark"}
          </button>
          <select
            value={locale}
            onChange={(e) => setLocale(e.target.value as Locale)}
            className={`px-3 py-1.5 text-sm rounded-lg border transition-colors cursor-pointer outline-none ${
              darkMode
                ? "bg-gray-800 border-gray-700 text-gray-200 hover:border-gray-500"
                : "bg-white border-gray-300 text-gray-700 hover:border-gray-400"
            }`}
          >
            {SUPPORTED_LOCALES.map((l) => (
              <option key={l} value={l}>
                {LOCALE_LABELS[l]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* the cutter component */}
      <VideoCutter
        ref={cutterRef}
        src={SAMPLE_VIDEO}
        locale={locale}
        onCutsChange={setCuts}
        darkMode={darkMode}
        showUndoRedo
      />

      {/* export / controls */}
      <div className="max-w-4xl mx-auto space-y-3">
        <div className="flex items-center gap-3 flex-wrap">
          <button
            onClick={handleExport}
            disabled={cuts.length === 0}
            className="px-4 py-2 text-sm font-medium rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-lg shadow-indigo-900/40"
          >
            📋 Export Cuts as JSON
          </button>

          <button
            onClick={() => cutterRef.current?.clearCuts()}
            disabled={cuts.length === 0}
            className={`px-4 py-2 text-sm font-medium rounded-xl disabled:opacity-40 disabled:cursor-not-allowed transition-colors border ${
              darkMode
                ? "bg-gray-800 hover:bg-gray-700 text-gray-300 border-gray-700"
                : "bg-white hover:bg-gray-100 text-gray-600 border-gray-300"
            }`}
          >
            🗑️ Clear All Cuts
          </button>

          {cuts.length > 0 && (
            <span className={`text-xs ${darkMode ? "text-gray-500" : "text-gray-400"}`}>
              {cuts.length} cut{cuts.length > 1 ? "s" : ""} active
            </span>
          )}
        </div>

        {exportJson && (
          <div className={`rounded-xl p-4 border ${darkMode ? "bg-gray-900 border-gray-800" : "bg-white border-gray-200"}`}>
            <div className="flex items-center justify-between mb-2">
              <h2 className={`text-xs font-semibold uppercase tracking-wider ${darkMode ? "text-gray-400" : "text-gray-500"}`}>
                Export JSON
              </h2>
              <button
                onClick={() => navigator.clipboard.writeText(exportJson)}
                className="text-xs text-indigo-500 hover:text-indigo-400 transition-colors"
              >
                📄 Copy to clipboard
              </button>
            </div>
            <pre className={`text-xs font-mono whitespace-pre-wrap overflow-x-auto max-h-48 ${darkMode ? "text-gray-300" : "text-gray-700"}`}>
              {exportJson}
            </pre>
          </div>
        )}
      </div>

      {/* footer hint */}
      <div className={`max-w-4xl mx-auto text-center text-xs ${darkMode ? "text-gray-600" : "text-gray-400"}`}>
        Built with React 19 • Tailwind CSS v4 • TypeScript
      </div>
    </div>
  );
}
