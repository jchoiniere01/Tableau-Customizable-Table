import type { TableSettings } from '../types';

declare global {
  interface Window {
    tableau: any;
  }
}

const SETTINGS_KEY = 'vizlibTableConfig';

const DEFAULT_SETTINGS: TableSettings = {
  worksheetName: '',
  pageSize: 250,
  columns: [],
  headerStyle: {
    fontFamily: 'system-ui',
    fontSize: 14,
    bold: true,
    italic: false,
    underline: false,
    textColor: '#111827',
    backgroundColor: '#f3f4f6'
  },
  bodyStyle: {
    fontFamily: 'system-ui',
    fontSize: 14,
    bold: false,
    italic: false,
    underline: false,
    textColor: '#111827'
  },
  title: {
    enabled: false,
    text: '',
    fontFamily: 'system-ui',
    fontSize: 18,
    bold: true,
    italic: false,
    underline: false,
    textColor: '#111827',
    align: 'left'
  }
};

export function loadSettings(): TableSettings {
  const tableauSettings = window?.tableau?.extensions?.settings;

  if (!tableauSettings || typeof tableauSettings.get !== 'function') {
    console.warn('Tableau settings API is not ready yet. Falling back to defaults.');
    return DEFAULT_SETTINGS;
  }

  const raw = tableauSettings.get(SETTINGS_KEY);

  if (!raw) {
    return DEFAULT_SETTINGS;
  }

  try {
    const parsed = JSON.parse(raw) as Partial<TableSettings>;

    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      worksheetName: parsed.worksheetName ?? DEFAULT_SETTINGS.worksheetName,
      pageSize: Number(parsed.pageSize ?? DEFAULT_SETTINGS.pageSize),
      rowHeight: parsed.rowHeight != null ? Number(parsed.rowHeight) : DEFAULT_SETTINGS.rowHeight,
      headerRowHeight: parsed.headerRowHeight != null
        ? Number(parsed.headerRowHeight)
        : DEFAULT_SETTINGS.headerRowHeight,
      showGridLines: parsed.showGridLines ?? DEFAULT_SETTINGS.showGridLines,
      gridLineColor: parsed.gridLineColor ?? DEFAULT_SETTINGS.gridLineColor,
      gridLineWidth: parsed.gridLineWidth != null
        ? Number(parsed.gridLineWidth)
        : DEFAULT_SETTINGS.gridLineWidth,
      columns: parsed.columns ?? DEFAULT_SETTINGS.columns,
      headerStyle: {
        ...DEFAULT_SETTINGS.headerStyle,
        ...parsed.headerStyle
      },
      bodyStyle: {
        ...DEFAULT_SETTINGS.bodyStyle,
        ...parsed.bodyStyle
      },
      title: {
        ...DEFAULT_SETTINGS.title,
        ...parsed.title
      }
    };
  } catch (error) {
    console.error('Failed to parse saved Tableau extension settings:', error);
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(settings: TableSettings): Promise<void> {
  window.tableau.extensions.settings.set(SETTINGS_KEY, JSON.stringify(settings));
  await window.tableau.extensions.settings.saveAsync();
}