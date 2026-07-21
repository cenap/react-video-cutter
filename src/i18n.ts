import { useCallback, useMemo } from "react";

/* ── supported locales ──────────────────────────────────── */

export const SUPPORTED_LOCALES = ["en", "tr", "ar", "ru"] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];

export const LOCALE_LABELS: Record<Locale, string> = {
  en: "English",
  tr: "Türkçe",
  ar: "العربية",
  ru: "Русский",
};

export const RTL_LOCALES: ReadonlySet<Locale> = new Set(["ar"]);

/* ── translations ───────────────────────────────────────── */

export type TranslationKey =
  | "markerStart"
  | "markerEnd"
  | "setStartAtCurrent"
  | "setEndAtCurrent"
  | "clearMarkers"
  | "keepSelected"
  | "deleteSelected"
  | "keyboardMarkStart"
  | "keyboardMarkEnd"
  | "keyboardKeep"
  | "keyboardDelete"
  | "keyboardClearMarkers"
  | "keyboardUndo"
  | "keyboardRedo"
  | "keyboardClearAllCuts"
  | "scheduledCuts"
  | "clearAll"
  | "exportCuts"
  | "copyClipboard"
  | "exportJson"
  | "undoBtn"
  | "redoBtn";

type TranslationMap = Record<TranslationKey, string>;

const translations: Record<string, TranslationMap> = {
  en: {
    markerStart: "Start:",
    markerEnd: "End:",
    setStartAtCurrent: "⏺ Set Start @ Current",
    setEndAtCurrent: "⏺ Set End @ Current",
    clearMarkers: "✕ Clear Markers",
    keepSelected: "✂️ Keep Selected",
    deleteSelected: "🗑️ Delete Selected",
    keyboardMarkStart: "Mark Start",
    keyboardMarkEnd: "Mark End",
    keyboardKeep: "Keep",
    keyboardDelete: "Delete",
    keyboardClearMarkers: "Clear Markers",
    keyboardUndo: "Undo",
    keyboardRedo: "Redo",
    keyboardClearAllCuts: "Clear All Cuts",
    scheduledCuts: "Scheduled Cuts ({count})",
    clearAll: "Clear All",
    exportCuts: "📋 Export Cuts as JSON",
    copyClipboard: "📄 Copy to clipboard",
    exportJson: "Export JSON",
    undoBtn: "↩ Undo",
    redoBtn: "↪ Redo",
  },

  tr: {
    markerStart: "Başlangıç:",
    markerEnd: "Bitiş:",
    setStartAtCurrent: "⏺ Başlangıcı İşaretle",
    setEndAtCurrent: "⏺ Bitişi İşaretle",
    clearMarkers: "✕ İşaretçileri Temizle",
    keepSelected: "✂️ Seçileni Koru",
    deleteSelected: "🗑️ Seçileni Sil",
    keyboardMarkStart: "Başlangıcı İşaretle",
    keyboardMarkEnd: "Bitişi İşaretle",
    keyboardKeep: "Koru",
    keyboardDelete: "Sil",
    keyboardClearMarkers: "İşaretçileri Temizle",
    keyboardUndo: "Geri Al",
    keyboardRedo: "İleri Al",
    keyboardClearAllCuts: "Tüm Kesimleri Temizle",
    scheduledCuts: "Planlanan Kesimler ({count})",
    clearAll: "Hepsini Temizle",
    exportCuts: "📋 JSON olarak dışa aktar",
    copyClipboard: "📄 Panoya kopyala",
    exportJson: "JSON'ı Dışa Aktar",
    undoBtn: "↩ Geri Al",
    redoBtn: "↪ İleri Al",
  },

  ar: {
    markerStart: "البداية:",
    markerEnd: "النهاية:",
    setStartAtCurrent: "⏺ تعيين البداية",
    setEndAtCurrent: "⏺ تعيين النهاية",
    clearMarkers: "✕ مسح العلامات",
    keepSelected: "✂️ الاحتفاظ بالمحدد",
    deleteSelected: "🗑️ حذف المحدد",
    keyboardMarkStart: "علامة البداية",
    keyboardMarkEnd: "علامة النهاية",
    keyboardKeep: "احتفاظ",
    keyboardDelete: "حذف",
    keyboardClearMarkers: "مسح العلامات",
    keyboardUndo: "تراجع",
    keyboardRedo: "إعادة",
    keyboardClearAllCuts: "مسح كل القصاصات",
    scheduledCuts: "القصاصات المجدولة ({count})",
    clearAll: "مسح الكل",
    exportCuts: "📋 تصدير القصاصات بصيغة JSON",
    copyClipboard: "📄 نسخ إلى الحافظة",
    exportJson: "تصدير JSON",
    undoBtn: "↩ تراجع",
    redoBtn: "↪ إعادة",
  },

  ru: {
    markerStart: "Начало:",
    markerEnd: "Конец:",
    setStartAtCurrent: "⏺ Установить начало",
    setEndAtCurrent: "⏺ Установить конец",
    clearMarkers: "✕ Очистить маркеры",
    keepSelected: "✂️ Сохранить выбранное",
    deleteSelected: "🗑️ Удалить выбранное",
    keyboardMarkStart: "Метка начала",
    keyboardMarkEnd: "Метка конца",
    keyboardKeep: "Сохранить",
    keyboardDelete: "Удалить",
    keyboardClearMarkers: "Очистить маркеры",
    keyboardUndo: "Отмена",
    keyboardRedo: "Повтор",
    keyboardClearAllCuts: "Очистить все обрезки",
    scheduledCuts: "Запланированные обрезки ({count})",
    clearAll: "Очистить всё",
    exportCuts: "📋 Экспорт обрезков в JSON",
    copyClipboard: "📄 Копировать",
    exportJson: "JSON экспорта",
    undoBtn: "↩ Отмена",
    redoBtn: "↪ Повтор",
  },
};

/* ── hook ────────────────────────────────────────────────── */

export function useTranslation(locale: string) {
  const isRtl = RTL_LOCALES.has(locale as Locale);

  const t = useCallback(
    (key: TranslationKey, params?: Record<string, string | number>): string => {
      const dict = translations[locale] ?? translations.en;
      let str = dict[key] ?? translations.en[key] ?? key;
      if (params) {
        for (const [k, v] of Object.entries(params)) {
          str = str.replace(`{${k}}`, String(v));
        }
      }
      return str;
    },
    [locale],
  );

  return useMemo(() => ({ t, isRtl }), [t, isRtl]);
}

/* ── raw access (for tests) ─────────────────────────────── */

export function getTranslation(
  locale: string,
  key: TranslationKey,
  params?: Record<string, string | number>,
): string {
  const dict = translations[locale] ?? translations.en;
  let str = dict[key] ?? translations.en[key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      str = str.replace(`{${k}}`, String(v));
    }
  }
  return str;
}
