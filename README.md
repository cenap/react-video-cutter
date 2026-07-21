<div align="center">

# 🎬 React Video Cutter

**A powerful, interactive video cutting component for React — with timeline markers, keyboard shortcuts, undo/redo, dark mode, and multi-language support.**

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-green)

[Features](#-features) • [Demo](#-demo) • [Installation](#-installation) • [Usage](#-usage) • [API](#-api) • [Contributing](#-contributing)

---

https://github.com/user-attachments/assets/4054af93-7e58-4aa1-bc18-5e2a21a93a7f

</div>

---

## ✨ Features

- 🎯 **Interactive Timeline** — Click or drag on the timeline to set precise start/end markers
- 🖱️ **Draggable Markers** — Fine-tune your selection by dragging marker handles
- ⌨️ **Keyboard Shortcuts** — Full keyboard control for power users
- ↩️ **Undo / Redo** — Full history with keyboard shortcuts (⌘Z / ⇧⌘Z / ⌘Y)
- 🌙 **Dark Mode** — Built-in dark/light theme support with toggle
- 🌍 **Multi-language** — English, Türkçe, العربية, Русский with RTL support
- ✂️ **Cut Modes** — Keep selected interval or delete selected interval
- ⏭️ **Auto-skip** — Cut intervals are automatically skipped during video playback
- 📋 **Export** — Export cuts as JSON for further processing
- 🎯 **Snap Intervals** — Snap markers to configurable time intervals
- 📱 **Touch Support** — Works on mobile devices with touch gestures
- 🧩 **Component API** — Clean React component with `forwardRef` and imperative handle

---

## 🚀 Demo

**[Try the live demo →](https://react-video-cutter-demo-jmazbzulu-salihcenap-4139s-projects.vercel.app/)**

Or clone the repo and run it locally:

```bash
npm install
npm run dev
```

The demo loads a sample video from Blender's open-source library so you can start cutting right away.

---

## 📦 Installation

```bash
npm install react-video-cutter
```

> ⚠️ **Note:** This package requires **React 19+** and **Tailwind CSS v4+** as peer dependencies.

### Tailwind CSS Setup

Make sure your project is using Tailwind CSS v4 with the Vite plugin:

```ts
// vite.config.ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
});
```

And import Tailwind in your CSS entry point:

```css
@import "tailwindcss";
```

---

## 🎮 Usage

### Basic Usage

```tsx
import { useRef, useState } from "react";
import { VideoCutter } from "react-video-cutter";
import type { CutInterval, VideoCutterHandle } from "react-video-cutter";

function App() {
  const cutterRef = useRef<VideoCutterHandle>(null);
  const [cuts, setCuts] = useState<CutInterval[]>([]);

  return (
    <VideoCutter
      ref={cutterRef}
      src="https://example.com/video.mp4"
      onCutsChange={setCuts}
    />
  );
}
```

### With All Features

```tsx
<VideoCutter
  ref={cutterRef}
  src="https://example.com/video.mp4"
  onCutsChange={handleCutsChange}
  locale="tr"                       // Turkish localization
  snapInterval={500}                // Snap to 500ms intervals
  darkMode                          // Dark mode
  showExport                        // Show export button
  showUndoRedo                      // Show undo/redo buttons
  undoLabel="↩ Geri Al"             // Custom undo label
  redoLabel="↪ İleri Al"            // Custom redo label
/>
```

### Programmatic Control via Ref

```tsx
const cutterRef = useRef<VideoCutterHandle>(null);

// Get current cuts
const cuts = cutterRef.current?.getCuts();

// Add a cut
cutterRef.current?.addCut({ id: "my-cut", startMs: 5000, endMs: 15000 });

// Remove a cut
cutterRef.current?.removeCut("my-cut");

// Replace all cuts
cutterRef.current?.setCuts([...newCuts]);

// Clear all cuts
cutterRef.current?.clearCuts();

// Undo/Redo
cutterRef.current?.undo();
cutterRef.current?.redo();
cutterRef.current?.canUndo(); // boolean
cutterRef.current?.canRedo(); // boolean
```

---

## ⌨️ Keyboard Shortcuts

| Key | Action |
|-----|--------|
| `I` | Set start marker at current video position |
| `O` | Set end marker at current video position |
| `K` | Keep selected interval (cut around it) |
| `D` | Delete selected interval |
| `Esc` | Clear markers |
| `⌘Z` / `Ctrl+Z` | Undo |
| `⇧⌘Z` / `Ctrl+Shift+Z` | Redo |
| `⌘Y` / `Ctrl+Y` | Redo (alternative) |
| `⇧⌫` / `Shift+Delete` | Clear all cuts |

---

## 📚 API

### `VideoCutterProps`

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `src` | `string` | **required** | URL to the video source |
| `onCutsChange` | `(cuts: CutInterval[]) => void` | — | Callback fired whenever cuts change |
| `locale` | `string` | `"en"` | Locale for UI translations (`en`, `tr`, `ar`, `ru`) |
| `snapInterval` | `number` | `0` | Snap interval in ms. `0` = no snapping |
| `darkMode` | `boolean` | `false` | Enables dark mode styling |
| `showExport` | `boolean` | `false` | Shows built-in export-as-JSON section |
| `showUndoRedo` | `boolean` | `false` | Shows undo/redo buttons |
| `undoLabel` | `string` | — | Custom label for the undo button |
| `redoLabel` | `string` | — | Custom label for the redo button |

### `VideoCutterHandle` (Ref API)

| Method | Returns | Description |
|--------|---------|-------------|
| `getCuts()` | `CutInterval[]` | Get all current cuts |
| `setCuts(cuts)` | `void` | Replace all cuts |
| `addCut(...cuts)` | `void` | Add one or more cuts |
| `removeCut(id)` | `void` | Remove a cut by ID |
| `clearCuts()` | `void` | Remove all cuts |
| `undo()` | `void` | Undo the last cut operation |
| `redo()` | `void` | Redo a previously undone operation |
| `canUndo()` | `boolean` | Whether undo is available |
| `canRedo()` | `boolean` | Whether redo is available |

### `CutInterval`

```ts
interface CutInterval {
  id: string;      // Unique identifier
  startMs: number; // Start time in milliseconds
  endMs: number;   // End time in milliseconds
}
```

---

## 🧪 Testing

The project includes a comprehensive test suite built with Vitest and Testing Library.

```bash
# Run tests
npm test

# Watch mode
npm run test:watch
```

---

## 🏗️ Build

```bash
npm run build
```

Produces optimized output in the `dist/` folder.

---

## 🌐 Localization

| Locale | Language | RTL |
|--------|----------|:---:|
| `en` | English | |
| `tr` | Türkçe (Turkish) | |
| `ar` | العربية (Arabic) | ✅ |
| `ru` | Русский (Russian) | |

To add a new locale, edit `src/i18n.ts` and add your translations.

---

## 🤝 Contributing

Contributions are welcome! Here's how you can help:

1. 🍴 **Fork** the repository
2. 🌿 **Create a feature branch** (`git checkout -b feature/amazing-feature`)
3. 🛠️ **Make your changes**
4. ✅ **Ensure tests pass** (`npm test`)
5. 📝 **Commit** (`git commit -m 'Add amazing feature'`)
6. 🚀 **Open a Pull Request**

### Development Setup

```bash
git clone https://github.com/cenap/react-video-cutter.git
cd react-video-cutter
npm install
npm run dev
```

---

## 📄 License

Distributed under the **MIT License**. See `LICENSE` for more information.

---

<div align="center">

**Built with ❤️ using [React](https://react.dev) • [Tailwind CSS](https://tailwindcss.com) • [TypeScript](https://www.typescriptlang.org) • [Vite](https://vitejs.dev) • [Vitest](https://vitest.dev)**

</div>
