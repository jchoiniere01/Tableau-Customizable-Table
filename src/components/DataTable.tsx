import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { List, type RowComponentProps } from 'react-window';
import { loadSettings } from '../tableau/settings';
import * as XLSX from 'xlsx';
import type {
  RenderRow,
  TableColumnConfig,
  TableSettings,
  ValueColorRule,
  VisibilityRule
} from '../types';


declare global {
  interface Window {
    tableau: any;
  }
}


type ColumnFilters = Record<string, string[]>;


const CHUNK_SIZE = 5000;
const INITIAL_VISIBLE_ROWS = 15000;
const VISIBLE_INCREMENT = 5000;
const LOAD_MORE_THRESHOLD_PX = 800;
const BACKGROUND_HYDRATE_THRESHOLD = 50000;
const FOOTER_HEIGHT = 42;
const ERROR_BANNER_HEIGHT = 34;
const FILTER_PANEL_WIDTH = 260;



function toDisplayString(value: unknown): string {
  if (value == null) return '';
  if (value instanceof Date) return value.toLocaleString();
  return String(value);
}


function normalizeValue(value: unknown): string | number {
  if (typeof value === 'number') return value;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (value instanceof Date) return value.getTime();


  const text = String(value ?? '').trim();
  if (text === '') return '';


  const numeric = Number(text);
  if (!Number.isNaN(numeric)) return numeric;


  const dateValue = new Date(text);
  if (!Number.isNaN(dateValue.getTime())) return dateValue.getTime();


  return text.toLowerCase();
}


function compareValues(
  left: unknown,
  operator: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte',
  right: unknown
): boolean {
  const a = normalizeValue(left);
  const b = normalizeValue(right);


  switch (operator) {
    case 'eq':
      return a === b;
    case 'neq':
      return a !== b;
    case 'gt':
      return a > b;
    case 'gte':
      return a >= b;
    case 'lt':
      return a < b;
    case 'lte':
      return a <= b;
    default:
      return false;
  }
}

function sanitizeSheetName(value: string) {
  const cleaned = (value || 'Sheet1').replace(/[:\\/?*\[\]]/g, '').trim();
  return cleaned.slice(0, 31) || 'Sheet1';
}

function sanitizeFileName(value: string) {
  return (value || 'table-export')
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .trim() || 'table-export';
}

function getHeaderCellStyle(
  settings: TableSettings,
  column?: TableColumnConfig
): React.CSSProperties {
  const global = settings.headerStyle;
  return {
    fontFamily: column?.headerFontFamily ?? global?.fontFamily,
    fontSize: column?.headerFontSize ?? global?.fontSize,
    fontWeight: column?.headerBold ?? global?.bold ? 700 : 400,
    fontStyle: (column?.headerItalic ?? global?.italic) ? 'italic' : 'normal',
    textDecoration: (column?.headerUnderline ?? global?.underline) ? 'underline' : 'none',
    textAlign: column?.align ?? 'left',
    color: column?.headerTextColor ?? global?.textColor,
    background: column?.headerBgColor ?? global?.backgroundColor,
  };
}

function matchesValueRule(
  rawValue: unknown,
  rule: ValueColorRule
): boolean {
  const actualNumber =
    typeof rawValue === 'number'
      ? rawValue
      : Number(rawValue);

  const ruleNumber =
    typeof rule.value === 'number'
      ? rule.value
      : Number(rule.value);

  const ruleNumber2 =
    typeof rule.value2 === 'number'
      ? rule.value2
      : Number(rule.value2);

  const actualText = String(rawValue ?? '');
  const ruleText = String(rule.value ?? '');

  switch (rule.operator) {
    case 'eq':
      return actualText === ruleText;
    case 'neq':
      return actualText !== ruleText;
    case 'gt':
      return !Number.isNaN(actualNumber) && !Number.isNaN(ruleNumber) && actualNumber > ruleNumber;
    case 'gte':
      return !Number.isNaN(actualNumber) && !Number.isNaN(ruleNumber) && actualNumber >= ruleNumber;
    case 'lt':
      return !Number.isNaN(actualNumber) && !Number.isNaN(ruleNumber) && actualNumber < ruleNumber;
    case 'lte':
      return !Number.isNaN(actualNumber) && !Number.isNaN(ruleNumber) && actualNumber <= ruleNumber;
    case 'between':
      return (
        !Number.isNaN(actualNumber) &&
        !Number.isNaN(ruleNumber) &&
        !Number.isNaN(ruleNumber2) &&
        actualNumber >= ruleNumber &&
        actualNumber <= ruleNumber2
      );
    default:
      return false;
  }
}

function getBodyCellStyle(
  settings: TableSettings,
  column?: TableColumnConfig
): React.CSSProperties {
  const global = settings.bodyStyle;
  return {
    fontFamily: column?.fontFamily ?? global?.fontFamily,
    fontSize: column?.fontSize ?? global?.fontSize,
    fontWeight: column?.bold ?? global?.bold ? 700 : 400,
    fontStyle: (column?.italic ?? global?.italic) ? 'italic' : 'normal',
    textDecoration: (column?.underline ?? global?.underline) ? 'underline' : 'none',
    textAlign: column?.align ?? 'left',
    color: column?.bodyTextColor ?? global?.textColor ?? '#111827',
    backgroundColor: column?.bodyBgColor ?? global?.backgroundColor ?? '#ffffff',
  };
}


function matchesVisibilityRule(value: unknown, rule: VisibilityRule): boolean {
  return compareValues(value, rule.operator, rule.value);
}


// function matchesValueColorRule(value: unknown, rule: ValueColorRule): boolean {
//   if (rule.operator === 'between') {
//     const a = normalizeValue(value);
//     const min = normalizeValue(rule.value);
//     const max = normalizeValue(rule.value2);


//     if (
//       typeof a === 'number' &&
//       typeof min === 'number' &&
//       typeof max === 'number'
//     ) {
//       return a >= min && a <= max;
//     }


//     return String(a) >= String(min) && String(a) <= String(max);
//   }


//   return compareValues(value, rule.operator, rule.value);
// }

function getValueBackgroundColor(
  column: TableColumnConfig,
  row: RenderRow
): string | undefined {
  const mode = column.valueBackgroundMode ?? 'none';

  if (mode === 'none') return undefined;

  if (mode === 'static') {
    return column.staticBackgroundColor;
  }

  if (mode === 'field' && column.valueBackgroundField) {
    const raw = row[column.valueBackgroundField];
    return typeof raw === 'string' && raw.trim() ? raw : undefined;
  }

  if (mode === 'rules') {
    const cellValue = row[column.fieldName];
    for (const rule of column.valueBackgroundRules ?? []) {
      if (matchesValueRule(cellValue, rule)) {
        return rule.color;
      }
    }
  }

  return undefined;
}


function isTruthyVisibilityValue(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (value == null) return false;


  const text = String(value).trim().toLowerCase();
  if (!text) return false;


  return !['false', '0', 'no', 'n', 'off', 'hidden'].includes(text);
}


// function getRuleColor(column: TableColumnConfig, row: RenderRow): string | undefined {
//   const sourceValue = row[column.fieldName];


//   for (const rule of column.valueColorRules ?? []) {
//     if (matchesValueColorRule(sourceValue, rule)) {
//       return rule.color;
//     }
//   }


//   return undefined;
// }


function getValueColor(
    column: TableColumnConfig,
    row: RenderRow
  ): string | undefined {
    const mode = column.valueColorMode ?? 'none';

    if (mode === 'none') return undefined;

    if (mode === 'static') {
      return column.staticValueColor;
    }

    if (mode === 'field' && column.valueColorField) {
      const raw = row[column.valueColorField];
      return typeof raw === 'string' && raw.trim() ? raw : undefined;
    }

    if (mode === 'rules') {
      const cellValue = row[column.fieldName];
      for (const rule of column.valueColorRules ?? []) {
        if (matchesValueRule(cellValue, rule)) {
          return rule.color;
        }
      }
    }

    return undefined;
  }


function isCellVisible(column: TableColumnConfig, row: RenderRow): boolean {
  switch (column.visibilityMode) {
    case 'always':
      return true;


    case 'field': {
      const raw = column.visibilityField ? row[column.visibilityField] : undefined;
      return isTruthyVisibilityValue(raw);
    }


    case 'rules': {
      const sourceValue = row[column.fieldName];
      const rules = column.visibilityRules ?? [];


      if (!rules.length) return true;


      return rules.some((rule) => matchesVisibilityRule(sourceValue, rule));
    }


    default:
      return true;
  }
}


function buildRowsFromDataTable(dataTable: any): RenderRow[] {
  const rows: RenderRow[] = [];


  for (const dataRow of dataTable.data) {
    const nextRow: RenderRow = {
      __rowId: crypto.randomUUID()
    };


    dataTable.columns.forEach((col: any, columnIndex: number) => {
      nextRow[col.fieldName] = dataRow[columnIndex]?.value;
    });


    rows.push(nextRow);
  }


  return rows;
}

function buildDistinctValuesByField(
  rows: RenderRow[],
  columns: TableColumnConfig[]
): Record<string, string[]> {
  const result: Record<string, string[]> = {};


  columns.forEach((col) => {
    const values = Array.from(
      new Set(rows.map((row) => toDisplayString(row[col.fieldName]).trim()))
    )
      .filter((value) => value !== '')
      .sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
      );


    result[col.fieldName] = values;
  });


  return result;
}


function normalizeSortValue(value: unknown): string | number {
  if (typeof value === 'number') return value;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (value instanceof Date) return value.getTime();


  const text = String(value ?? '').trim();
  if (!text) return '';


  const numeric = Number(text);
  if (!Number.isNaN(numeric)) return numeric;


  const dateValue = new Date(text);
  if (!Number.isNaN(dateValue.getTime())) return dateValue.getTime();


  return text.toLowerCase();
}


function FilterIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      aria-hidden="true"
      style={{ display: 'block' }}
    >
      <path
        d="M2 3.25C2 2.56 2.56 2 3.25 2h9.5C13.44 2 14 2.56 14 3.25c0 .3-.11.6-.31.83L10 8.3v4.2c0 .28-.16.54-.42.67l-2 1A.75.75 0 0 1 6.5 13.5V8.3L2.31 4.08A1.24 1.24 0 0 1 2 3.25Z"
        fill="currentColor"
      />
    </svg>
  );
}


interface WorksheetChunkResult {
  rows: RenderRow[];
  pageCount: number;
  totalRowCount: number;
  pageIndex: number;
}


async function fetchWorksheetChunk(
  worksheetName: string,
  pageSize: number,
  requestedPage: number
): Promise<WorksheetChunkResult> {
  const dashboard = window.tableau.extensions.dashboardContent.dashboard;
  const worksheet = dashboard.worksheets.find((w: any) => w.name === worksheetName);


  if (!worksheet) {
    throw new Error(`Worksheet "${worksheetName}" not found.`);
  }


  const reader = await worksheet.getSummaryDataReaderAsync(pageSize);


  try {
    const pageCount = reader.pageCount;
    const totalRowCount = reader.totalRowCount;


    if (pageCount === 0 || totalRowCount === 0) {
      return {
        rows: [],
        pageCount: 0,
        totalRowCount: 0,
        pageIndex: 0
      };
    }


    const safePage = Math.max(0, Math.min(requestedPage, pageCount - 1));
    const page = await reader.getPageAsync(safePage);


    return {
      rows: buildRowsFromDataTable(page),
      pageCount,
      totalRowCount,
      pageIndex: safePage
    };
  } finally {
    await reader.releaseAsync();
  }
}


function getColumnWidth(column: TableColumnConfig): number {
  return column.width ?? 180;
}


type VirtualRowExtraProps = {
  rows: RenderRow[];
  columns: TableColumnConfig[];
  totalTableWidth: number;
  rowHeight: number;
  cellBorder: string;
  showGridLines: boolean;
  gridLineColor: string;
  gridLineWidth: number;
  settings: TableSettings;
};


function VirtualRow({
  index,
  style,
  rows,
  columns,
  totalTableWidth,
  rowHeight,
  cellBorder,
  showGridLines,
  gridLineColor,
  gridLineWidth,
  settings
}: RowComponentProps<VirtualRowExtraProps>) {
  const row = rows[index];


  return (
    <div
      style={{
        ...style,
        display: 'flex',
        alignItems: 'stretch',
        background: '#ffffff',
        width: totalTableWidth,
        minWidth: totalTableWidth,
        height: rowHeight
      }}
    >
      {columns.map((col, columnIndex) => {
        const visible = isCellVisible(col, row);
        const valueColor = getValueColor(col, row);
        const valueBackgroundColor = getValueBackgroundColor(col, row);
        const width = getColumnWidth(col);
        const bodyStyle = getBodyCellStyle(settings, col);


        return (
          <div
            key={`${row.__rowId}-${col.id}`}
            style={{
              boxSizing: 'border-box',
              width,
              minWidth: width,
              maxWidth: width,
              height: rowHeight,
              minHeight: rowHeight,
              padding: col.wrapText ? '8px 12px' : '0 12px',
              borderBottom: cellBorder,
              borderRight:
                showGridLines && columnIndex < columns.length - 1
                  ? `${gridLineWidth}px solid ${gridLineColor}`
                  : 'none',
              display: 'flex',
              alignItems: col.wrapText ? 'flex-start' : 'center',
              justifyContent:
                col.align === 'right'
                  ? 'flex-end'
                  : col.align === 'center'
                  ? 'center'
                  : 'flex-start',
              textAlign: col.align ?? 'left',
              overflow: 'hidden',
              lineHeight: 1.2,
              ...bodyStyle,
              backgroundColor: visible
                ? valueBackgroundColor ?? bodyStyle.backgroundColor ?? '#ffffff'
                : bodyStyle.backgroundColor ?? '#ffffff',
              color: visible
                ? valueColor ?? bodyStyle.color ?? '#111827'
                : 'transparent'
            }}
            title={visible ? toDisplayString(row[col.fieldName]) : ''}
          >
            <span
              style={{
                display: 'block',
                width: '100%',
                whiteSpace: col.wrapText ? 'normal' : 'nowrap',
                overflowWrap: col.wrapText ? 'break-word' : 'normal',
                wordBreak: col.wrapText ? 'break-word' : 'normal',
                textOverflow: col.wrapText ? 'clip' : 'ellipsis',
                overflow: 'hidden'
              }}
            >
              {visible ? toDisplayString(row[col.fieldName]) : ''}
            </span>
          </div>
        );
      })}
    </div>
  );
}


export default function DataTable() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<any>(null);
  const listOuterRef = useRef<HTMLDivElement | null>(null);
  const filterPopoverRef = useRef<HTMLDivElement | null>(null);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);

  const [rows, setRows] = useState<RenderRow[]>([]);
  const [displayRowCount, setDisplayRowCount] = useState(INITIAL_VISIBLE_ROWS);
  const [sortField, setSortField] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [settings, setSettings] = useState<TableSettings>(loadSettings());

  const showTitle = settings.title?.show ?? false;
  const tableTitle = settings.title?.text?.trim() || 'Table';
  const titleBarHeight = settings.title?.height ?? 44;
  const titleAlign = settings.title?.align ?? 'left';

  const [loading, setLoading] = useState(true);
  const [reloading, setReloading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [backgroundHydrating, setBackgroundHydrating] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [allRowsLoaded, setAllRowsLoaded] = useState(false);

  const [error, setError] = useState('');
  const [columnFilters, setColumnFilters] = useState<ColumnFilters>({});
  const [openFilterField, setOpenFilterField] = useState<string | null>(null);
  const [totalRowCount, setTotalRowCount] = useState(0);
  const [readerPageCount, setReaderPageCount] = useState(0);
  const [nextReaderPage, setNextReaderPage] = useState(0);
  const [hasMoreRows, setHasMoreRows] = useState(false);
  const [filterDomainValues, setFilterDomainValues] = useState<
    Record<string, string[]>
  >({});
  const [filterDomainsLoading, setFilterDomainsLoading] = useState(false);
  const [tableHeight, setTableHeight] = useState(400);
  const [scrollLeft, setScrollLeft] = useState(0);
  const resolvedSettings = settings ?? loadSettings();
  const enabledColumns = useMemo(() => {
    return (settings?.columns ?? []).filter((col) => col.enabled);
  }, [settings]);


  const effectiveRowHeight = settings?.rowHeight ?? 41;
  const effectiveHeaderRowHeight = settings?.headerRowHeight ?? 45;
  const showGridLines = settings?.showGridLines ?? true;
  const gridLineColor = settings?.gridLineColor ?? '#e5e7eb';
  const gridLineWidth = settings?.gridLineWidth ?? 1;


  const cellBorder = showGridLines
    ? `${gridLineWidth}px solid ${gridLineColor}`
    : 'none';


  const totalTableWidth = useMemo(() => {
    return enabledColumns.reduce((sum, col) => sum + getColumnWidth(col), 0);
  }, [enabledColumns]);


  const sortedRows = useMemo(() => {
    const nextRows = [...rows];

    if (sortField) {
      nextRows.sort((a, b) => {
        const left = normalizeSortValue(a[sortField]);
        const right = normalizeSortValue(b[sortField]);

        if (left < right) return sortDirection === 'asc' ? -1 : 1;
        if (left > right) return sortDirection === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return nextRows;
  }, [rows, sortField, sortDirection]);

  const visibleRows = useMemo(() => {
    return sortedRows.slice(0, displayRowCount);
  }, [sortedRows, displayRowCount]);


  const virtualRowProps = useMemo(
    () => ({
      rows: visibleRows,
      columns: enabledColumns,
      totalTableWidth,
      rowHeight: effectiveRowHeight,
      cellBorder,
      showGridLines,
      gridLineColor,
      gridLineWidth,
      settings: resolvedSettings
    }),
    [
      visibleRows,
      enabledColumns,
      totalTableWidth,
      effectiveRowHeight,
      cellBorder,
      showGridLines,
      gridLineColor,
      gridLineWidth
    ]
  );

  async function loadInitialRows(nextSettings?: TableSettings): Promise<RenderRow[]> {
    const activeSettings = nextSettings ?? settings;
    if (!activeSettings?.worksheetName) return [];

    const pageSize = activeSettings.pageSize ?? CHUNK_SIZE;
    const initialRows: RenderRow[] = [];

    const firstResult = await fetchWorksheetChunk(
      activeSettings.worksheetName,
      pageSize,
      0
    );

    setReaderPageCount(firstResult.pageCount);
    setTotalRowCount(firstResult.totalRowCount);

    if (firstResult.pageCount === 0 || firstResult.totalRowCount === 0) {
      setRows([]);
      setDisplayRowCount(0);
      setNextReaderPage(0);
      setHasMoreRows(false);
      setAllRowsLoaded(true);
      return [];
    }

    const initialPageTarget = Math.min(
      Math.ceil(INITIAL_VISIBLE_ROWS / pageSize),
      firstResult.pageCount
    );

    initialRows.push(...firstResult.rows);

    for (let pageIndex = 1; pageIndex < initialPageTarget; pageIndex += 1) {
      const result = await fetchWorksheetChunk(
        activeSettings.worksheetName,
        pageSize,
        pageIndex
      );
      initialRows.push(...result.rows);
    }

    setRows(initialRows);
    setDisplayRowCount(Math.min(INITIAL_VISIBLE_ROWS, initialRows.length));
    setNextReaderPage(initialPageTarget);
    setHasMoreRows(initialPageTarget < firstResult.pageCount);
    setAllRowsLoaded(initialPageTarget >= firstResult.pageCount);

    return initialRows;
  }

  

  const safeTableHeight = (() => {
    const container = containerRef.current;
    if (!container) return tableHeight;


    const total = container.clientHeight;


    // Rough sum of non‑body chrome:
    const footer = 32; // footer padding + border
    const header = effectiveHeaderRowHeight;
    const errorBanner = error && rows.length > 0 ? 32 : 0;
    const buffer = 4;


    const titleBar = showTitle ? titleBarHeight : 0;
    const maxBody = total - footer - header - titleBar - errorBanner - buffer;


    return Math.max(48, Math.min(tableHeight, maxBody));
  })();


  const loadMoreRows = useCallback(async () => {
    if (loadingMore || !hasMoreRows || !settings?.worksheetName) return;

    setLoadingMore(true);
    setError('');

    try {
      const result = await fetchWorksheetChunk(
        settings.worksheetName,
        settings.pageSize ?? CHUNK_SIZE,
        nextReaderPage
      );

      setRows((prev) => [...prev, ...result.rows]);
      setReaderPageCount(result.pageCount);
      setTotalRowCount(result.totalRowCount);

      const upcomingPage = nextReaderPage + 1;
      setNextReaderPage(upcomingPage);
      setHasMoreRows(upcomingPage < result.pageCount);

      if (upcomingPage >= result.pageCount) {
        setAllRowsLoaded(true);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load more rows.');
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, hasMoreRows, settings, nextReaderPage]);

  const hydrateAllRows = useCallback(
    async (nextSettings?: TableSettings): Promise<RenderRow[]> => {
      const activeSettings = nextSettings ?? settings;
      if (!activeSettings?.worksheetName) return rows;
      if (allRowsLoaded) return rows;

      setBackgroundHydrating(true);
      setError('');

      try {
        let pageIndex = nextReaderPage;
        const cachedRows = [...rows];

        while (pageIndex < readerPageCount) {
          const result = await fetchWorksheetChunk(
            activeSettings.worksheetName,
            activeSettings.pageSize ?? CHUNK_SIZE,
            pageIndex
          );
          cachedRows.push(...result.rows);
          pageIndex += 1;
        }

        setRows(cachedRows);
        setNextReaderPage(readerPageCount);
        setHasMoreRows(false);
        setAllRowsLoaded(true);

        return cachedRows;
      } catch (err: any) {
        setError(err.message || 'Failed to load all rows.');
        throw err;
      } finally {
        setBackgroundHydrating(false);
      }
    },
    [settings, rows, allRowsLoaded, nextReaderPage, readerPageCount]
  );

  const loadFilterDomains = useCallback(
    async (sourceRows: RenderRow[], nextSettings?: TableSettings) => {
      const activeSettings = nextSettings ?? settings;
      if (!activeSettings) return;

      const enabled = (activeSettings.columns ?? []).filter((col) => col.enabled);

      setFilterDomainsLoading(true);

      try {
        const domains = buildDistinctValuesByField(sourceRows, enabled);
        setFilterDomainValues(domains);
      } catch (err: any) {
        setError(err.message || 'Failed to load filter values.');
      } finally {
        setFilterDomainsLoading(false);
      }
    },
    [settings]
  );


  const refreshAllData = useCallback(
    async (nextSettings?: TableSettings) => {
      const activeSettings = nextSettings ?? settings;
      if (!activeSettings?.worksheetName) return;

      setReloading(true);
      setError('');

      try {
        const initialRows = await loadInitialRows(activeSettings);
        await loadFilterDomains(initialRows, activeSettings);
      } catch (err: any) {
        setError(err.message || 'Failed to refresh table data.');
      } finally {
        setReloading(false);
      }
    },
    [settings, loadFilterDomains]
  );


  useEffect(() => {
    let mounted = true;


    async function init() {
      try {
        await window.tableau.extensions.initializeAsync({
          configure: async () => {
            await window.tableau.extensions.ui.displayDialogAsync(
              'YOUR-CONFIG-URL-HERE',
              '',
              { height: 600, width: 1100 }
            );
          }
        });


        const nextSettings = loadSettings();


        if (!mounted) return;
        setSettings(nextSettings);


        if (!nextSettings.worksheetName) {
          throw new Error('No worksheet configured.');
        }


        const initialRows = await loadInitialRows(nextSettings);
        await loadFilterDomains(initialRows, nextSettings);
      } catch (err: any) {
        if (!mounted) return;
        setError(err.message || 'Failed to load table data.');
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }


    void init();


    return () => {
      mounted = false;
    };
  }, []);


  useEffect(() => {
    const outer = listOuterRef.current;
    if (!outer) return;


    const handleScroll = () => {
      setScrollLeft(outer.scrollLeft);
    };


    outer.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();


    return () => outer.removeEventListener('scroll', handleScroll);
  }, []);
 
  useEffect(() => {
    if (!settings?.worksheetName) return;


    const dashboard = window.tableau.extensions.dashboardContent.dashboard;
    const unregisterFns: Array<() => void> = [];


    async function handleExternalChange() {
      await refreshAllData();
    }


    dashboard.worksheets.forEach((worksheet: any) => {
      const unregisterFilter = worksheet.addEventListener(
        window.tableau.TableauEventType.FilterChanged,
        handleExternalChange
      );


      unregisterFns.push(() => {
        try {
          unregisterFilter?.();
        } catch {}
      });
    });


    return () => {
      unregisterFns.forEach((dispose) => dispose());
    };
  }, [settings?.worksheetName, refreshAllData]);

  useEffect(() => {
    if (
      loading ||
      reloading ||
      allRowsLoaded ||
      backgroundHydrating ||
      totalRowCount === 0 ||
      totalRowCount > BACKGROUND_HYDRATE_THRESHOLD
    ) {
      return;
    }

    void hydrateAllRows();
  }, [
    loading,
    reloading,
    allRowsLoaded,
    backgroundHydrating,
    totalRowCount,
    hydrateAllRows
  ]);

  useEffect(() => {
    function handleDocumentClick(event: MouseEvent) {
      const target = event.target as Node;


      const clickedPopover =
        filterPopoverRef.current && filterPopoverRef.current.contains(target);


      const clickedButton =
        filterButtonRef.current && filterButtonRef.current.contains(target);


      if (!clickedPopover && !clickedButton) {
        setOpenFilterField(null);
      }
    }


    if (openFilterField) {
      document.addEventListener('click', handleDocumentClick);
    }


    return () => {
      document.removeEventListener('click', handleDocumentClick);
    };
  }, [openFilterField]);


 
  const middleRef = useRef<HTMLDivElement | null>(null);


  useEffect(() => {
    function updateHeight() {
      const container = containerRef.current;
      if (!container) return;


      const total = container.clientHeight;


      // Height used by header row:
      const header = effectiveHeaderRowHeight;


      // Height used by footer:
      const footer = 32; // your footer padding + border ≈ 32px


      // Height used by the top error banner (only if visible):
      const errorBanner = error && rows.length > 0 ? 32 : 0;


      // Small safety buffer so we never overrun the host container:
      const buffer = 6;


      const titleBar = showTitle ? titleBarHeight : 0;

      const available =
        total - header - footer - titleBar - errorBanner - buffer;


      setTableHeight(Math.max(48, available));
    }


    updateHeight();


    const observerTarget = containerRef.current;
    if (!observerTarget) return;


    const observer = new ResizeObserver(() => updateHeight());
    observer.observe(observerTarget);


    window.addEventListener('resize', updateHeight);


    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateHeight);
    };
  }, [effectiveHeaderRowHeight, error, rows.length, showTitle, titleBarHeight]);




  async function applyWorksheetFilter(fieldName: string, selectedValues: string[]) {
    if (!settings?.worksheetName) return;


    const dashboard = window.tableau.extensions.dashboardContent.dashboard;
    const worksheet = dashboard.worksheets.find(
      (w: any) => w.name === settings.worksheetName
    );


    if (!worksheet) {
      throw new Error(`Worksheet "${settings.worksheetName}" not found.`);
    }


    if (selectedValues.length === 0) {
      await worksheet.clearFilterAsync(fieldName);
    } else {
      await worksheet.applyFilterAsync(
        fieldName,
        selectedValues,
        window.tableau.FilterUpdateType.Replace
      );
    }
  }


  async function toggleColumnFilterValue(fieldName: string, value: string) {
    let nextValues: string[] = [];

    setColumnFilters((prev) => {
      const current = prev[fieldName] ?? [];
      const exists = current.includes(value);

      nextValues = exists
        ? current.filter((item) => item !== value)
        : [...current, value];

      const nextFilters = { ...prev };

      if (nextValues.length === 0) {
        delete nextFilters[fieldName];
      } else {
        nextFilters[fieldName] = nextValues;
      }

      return nextFilters;
    });

    setReloading(true);
    setError('');

    try {
      await applyWorksheetFilter(fieldName, nextValues);
      const initialRows = await loadInitialRows();
      await loadFilterDomains(initialRows);
    } catch (err: any) {
      setError(err.message || 'Failed to apply filter.');
    } finally {
      setReloading(false);
    }
  }


  async function clearColumnFilter(fieldName: string) {
    setReloading(true);
    setError('');
    setOpenFilterField(null);

    setColumnFilters((prev) => {
      const nextFilters = { ...prev };
      delete nextFilters[fieldName];
      return nextFilters;
    });

    try {
      await applyWorksheetFilter(fieldName, []);
      const initialRows = await loadInitialRows();
      await loadFilterDomains(initialRows);
    } catch (err: any) {
      setError(err.message || 'Failed to clear filter.');
    } finally {
      setReloading(false);
    }
  }


  function handleListScroll(event: any) {
    const currentTarget = event?.currentTarget as HTMLElement | undefined;
    const scrollContainer = currentTarget ?? event?.target ?? null;

    if (!scrollContainer) return;

    const element = scrollContainer as HTMLElement;
    setScrollLeft(element.scrollLeft ?? 0);

    const distanceFromBottom =
      element.scrollHeight - element.scrollTop - element.clientHeight;

    if (distanceFromBottom < LOAD_MORE_THRESHOLD_PX) {
      if (displayRowCount < rows.length) {
        setDisplayRowCount((prev) =>
          Math.min(prev + VISIBLE_INCREMENT, rows.length)
        );
      } else if (hasMoreRows) {
        void loadMoreRows();
      }
    }
  }

  async function handleSort(fieldName: string) {
    try {
      if (!allRowsLoaded) {
        setReloading(true);
        await hydrateAllRows();
      }

      if (sortField === fieldName) {
        setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
      } else {
        setSortField(fieldName);
        setSortDirection('asc');
      }

      setDisplayRowCount((prev) => Math.max(prev, INITIAL_VISIBLE_ROWS));
    } catch {
      // error already set
    } finally {
      setReloading(false);
    }
  }

  const handleExport = async () => {
    try {
      const sourceRows = await hydrateAllRows();

      const exportRows = sourceRows.map((row) => {
        const record: Record<string, string | number | boolean | null> = {};

        enabledColumns.forEach((col) => {
          const header = col.label?.trim() || col.fieldName;
          const visible = isCellVisible(col, row);
          record[header] = visible ? toDisplayString(row[col.fieldName]) : '';
        });

        return record;
      });

      const worksheet = XLSX.utils.json_to_sheet(exportRows);

      worksheet['!cols'] = enabledColumns.map((col) => ({
        wch: Math.max(10, Math.round((getColumnWidth(col) || 120) / 10))
      }));

      const workbook = XLSX.utils.book_new();

      const exportTitle =
        resolvedSettings.title?.text?.trim() ||
        resolvedSettings.worksheetName ||
        'Sheet1';

      const sheetName = sanitizeSheetName(exportTitle);
      const fileBase = sanitizeSheetName(exportTitle);
            
      XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
      XLSX.writeFile(workbook, `${fileBase}.xlsx`);
    } catch (error) {
      console.error('Export failed', error);
      alert('Export failed. Check console for details.');
    }
  };


  if (loading) {
    return <div style={{ padding: 16 }}>Loading table…</div>;
  }


  if (error && !rows.length) {
    return <div style={{ padding: 16, color: '#b91c1c' }}>{error}</div>;
  }


  if (!settings) {
    return <div style={{ padding: 16 }}>No settings found.</div>;
  }


  if (!enabledColumns.length) {
    return <div style={{ padding: 12 }}>No enabled columns.</div>;
  }

  

  return (
    <div
      ref={containerRef}
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: 'calc(100% - 6px)',
        minHeight: 0,
        minWidth: 0,
        overflow: 'hidden',
        boxSizing: 'border-box',
        background: '#ffffff',
        fontFamily: 'Arial, sans-serif'
      }}
    >
      {error && rows.length > 0 && (
        <div
          style={{
            flexShrink: 0,
            padding: '8px 12px',
            color: '#b91c1c',
            borderBottom: '1px solid #fecaca',
            background: '#fef2f2',
            fontSize: 12
          }}
        >
          {error}
        </div>
      )}


      <div
        style={{
          flex: 1,
          minHeight: 0,
          minWidth: 0,
          overflow: 'hidden',
          background: '#ffffff',
          display: 'flex',
          flexDirection: 'column',
          position: 'relative'
        }}
      >
        <div
          style={{
            flexShrink: 0,
            overflow: 'visible',
            borderBottom: '1px solid #d1d5db',
            position: 'relative',
            zIndex: 50,
            background: '#f3f4f6'
          }}
        >
        
        {showTitle && (
          <div
            style={{
              flexShrink: 0,
              height: titleBarHeight,
              minHeight: titleBarHeight,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0 12px',
              background: settings.title?.backgroundColor ?? '#ffffff',
              borderBottom: `${gridLineWidth}px solid ${gridLineColor}`,
              boxSizing: 'border-box'
            }}
          >
            <div
              style={{
                flex: 1,
                minWidth: 0,
                display: 'flex',
                justifyContent:
                  titleAlign === 'center'
                    ? 'center'
                    : titleAlign === 'right'
                    ? 'flex-end'
                    : 'flex-start'
              }}
            >
              <div
                title={tableTitle}
                style={{
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  fontSize: settings.title?.fontSize ?? 16,
                  fontFamily: settings.title?.fontFamily ?? 'Arial, sans-serif',
                  fontWeight: settings.title?.bold ? 700 : 400,
                  fontStyle: settings.title?.italic ? 'italic' : 'normal',
                  textDecoration: settings.title?.underline ? 'underline' : 'none',
                  color: settings.title?.textColor ?? '#111827'
                }}
              >
                {tableTitle}
              </div>
            </div>

            <button
              type="button"
              aria-label="Export"
              title="Export"
              onClick={() => void handleExport()}
              style={{
                width: 24,
                height: 24,
                marginLeft: 12,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 0,
                border: 'none',
                background: 'transparent',
                cursor: 'pointer',
                flexShrink: 0
              }}
            >
              <img
                src="https://img.icons8.com/color/48/microsoft-excel-2019--v1.png"
                alt=""
                width={18}
                height={18}
                style={{ display: 'block' }}
              />
            </button>
          </div>
        )}
        
          <div
            style={{
              width: totalTableWidth,
              minWidth: totalTableWidth,
              display: 'flex',
              background: '#f3f4f6',
              height: effectiveHeaderRowHeight,
              transform: `translateX(-${scrollLeft}px)`,
              willChange: 'transform'
            }}
          >
            {enabledColumns.map((col, columnIndex) => {
              const isSortable = col.sortable ?? true;
              const isSearchable = col.searchable ?? true;
              const isSorted = sortField === col.fieldName;
              const selectedValues = columnFilters[col.fieldName] ?? [];
              const hasActiveFilter = selectedValues.length > 0;
              const distinctValues = filterDomainValues[col.fieldName] ?? [];
              const shouldOpenFromLeft = columnIndex < 2;
              const width = getColumnWidth(col);
              const isFilterOpen = openFilterField === col.fieldName;


              return (
                <div
                  key={col.id}
                  style={{
                    boxSizing: 'border-box',
                    width,
                    minWidth: width,
                    maxWidth: width,
                    padding: '10px 12px',
                    background: col.headerBgColor ?? '#f3f4f6',
                    color: col.headerTextColor ?? '#111827',
                    whiteSpace: col.headerWrapText ? 'normal' : 'nowrap',
                    display: 'flex',
                    alignItems: col.headerWrapText ? 'flex-start' : 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    position: 'relative',
                    zIndex: isFilterOpen ? 60 : 1,
                    borderBottom: cellBorder,
                    borderRight:
                      showGridLines && columnIndex < enabledColumns.length - 1
                        ? `${gridLineWidth}px solid ${gridLineColor}`
                        : 'none',
                    overflow: 'visible',
                    ...getHeaderCellStyle(settings, col),
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (isSortable) {
                        handleSort(col.fieldName);
                      }
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      background: 'transparent',
                      border: 'none',
                      padding: 0,
                      margin: 0,
                      color: 'inherit',
                      cursor: isSortable ? 'pointer' : 'default',
                      font: 'inherit',
                      minWidth: 0,
                      flex: 1,
                      overflow: 'hidden'
                    }}
                  >
                    <span
                      style={{
                        overflow: 'hidden',
                        textOverflow: col.headerWrapText ? 'clip' : 'ellipsis',
                        whiteSpace: col.headerWrapText ? 'normal' : 'nowrap',
                        overflowWrap: col.headerWrapText ? 'break-word' : 'normal',
                        wordBreak: col.headerWrapText ? 'break-word' : 'normal'
                      }}
                    >
                      {col.label}
                    </span>


                    <span style={{ minWidth: 10 }}>
                      {isSortable && isSorted
                        ? sortDirection === 'asc'
                          ? '▲'
                          : '▼'
                        : ''}
                    </span>
                  </button>


                  {isSearchable && (
                    <div
                      style={{
                        position: 'relative',
                        color: 'inherit',
                        overflow: 'visible',
                        zIndex: isFilterOpen ? 70 : 1
                      }}
                    >
                      <button
                        type="button"
                        ref={isFilterOpen ? filterButtonRef : null}
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenFilterField((prev) =>
                            prev === col.fieldName ? null : col.fieldName
                          );
                        }}
                        title="Filter column"
                        aria-expanded={isFilterOpen}
                        aria-haspopup="dialog"
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: 4,
                          border: '1px solid currentColor',
                          background: hasActiveFilter
                            ? 'rgba(255,255,255,0.18)'
                            : 'transparent',
                          color: 'inherit',
                          opacity: hasActiveFilter ? 1 : 0.9,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                          flexShrink: 0,
                          padding: 0
                        }}
                      >
                        <FilterIcon />
                      </button>


                      {isFilterOpen && (
                        <div
                          ref={filterPopoverRef}
                          style={{
                            position: 'absolute',
                            top: 'calc(100% + 8px)',
                            left: shouldOpenFromLeft ? 0 : 'auto',
                            right: shouldOpenFromLeft ? 'auto' : 0,
                            width: FILTER_PANEL_WIDTH,
                            maxWidth: FILTER_PANEL_WIDTH,
                            maxHeight: 320,
                            overflow: 'auto',
                            background: '#ffffff',
                            border: '1px solid #d1d5db',
                            borderRadius: 8,
                            padding: 10,
                            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.12)',
                            zIndex: 9999,
                            color: '#111827',
                            transform: 'translate3d(0, 0, 0)'
                          }}
                        >
                          <div
                            style={{
                              fontSize: 12,
                              fontWeight: 600,
                              marginBottom: 8,
                              color: '#374151'
                            }}
                          >
                            Filter {col.label}
                          </div>


                          <div
                            style={{
                              display: 'grid',
                              gap: 6,
                              maxHeight: 220,
                              overflowY: 'auto',
                              marginBottom: 10
                            }}
                          >
                            {filterDomainsLoading ? (
                              <div style={{ fontSize: 12, color: '#6b7280' }}>
                                Loading values...
                              </div>
                            ) : distinctValues.length === 0 ? (
                              <div style={{ fontSize: 12, color: '#6b7280' }}>
                                No values available.
                              </div>
                            ) : (
                              distinctValues.map((value) => {
                                const checked = selectedValues.includes(value);


                                return (
                                  <label
                                    key={`${col.fieldName}-${value}`}
                                    style={{
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: 8,
                                      fontSize: 13,
                                      color: '#111827'
                                    }}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() =>
                                        void toggleColumnFilterValue(col.fieldName, value)
                                      }
                                    />
                                    <span
                                      style={{
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                        whiteSpace: 'nowrap'
                                      }}
                                      title={value}
                                    >
                                      {value}
                                    </span>
                                  </label>
                                );
                              })
                            )}
                          </div>


                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              gap: 8
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => void clearColumnFilter(col.fieldName)}
                              style={{ padding: '6px 10px' }}
                            >
                              Clear
                            </button>


                            <button
                              type="button"
                              onClick={() => setOpenFilterField(null)}
                              style={{ padding: '6px 10px' }}
                            >
                              Close
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>


        <div
          style={{
            flex: 1,
            minHeight: 0,
            minWidth: 0,
            overflow: 'hidden',
            boxSizing: 'border-box'
          }}
        >
          <List
          listRef={listRef}
          rowComponent={VirtualRow}
          rowCount={visibleRows.length}
          rowHeight={effectiveRowHeight}
          rowProps={virtualRowProps}
          overscanCount={12}
          onScroll={handleListScroll}          
          style={{
            height: safeTableHeight,
            width: '100%',
            maxWidth: '100%'
          }}
        />
        </div>


        {loadingMore && (
          <div
            style={{
              flexShrink: 0,
              padding: '8px 12px',
              borderTop: '1px solid #e5e7eb',
              color: '#6b7280',
              fontSize: 12,
              background: '#ffffff'
            }}
          >
            Loading more rows...
          </div>
        )}
      </div>


      <div
        style={{
          flexShrink: 0,
          boxSizing: 'border-box',
          padding: '8px 12px',
          borderTop: '1px solid #e5e7eb',
          background: '#f9fafb',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          fontSize: 12,
          color: '#374151'
        }}
      >
        <div>
          Showing {Math.min(displayRowCount, visibleRows.length).toLocaleString()} of{' '}
          {totalRowCount.toLocaleString()} rows
        </div>


        <div>
          {reloading
            ? 'Refreshing...'
            : exporting
              ? 'Preparing export...'
              : backgroundHydrating
                ? 'Loading full dataset in background...'
                : loadingMore
                  ? 'Loading more...'
                  : hasMoreRows || displayRowCount < rows.length
                    ? `More rows available (${readerPageCount} internal chunks total)`
                    : allRowsLoaded
                      ? 'All available rows loaded'
                      : 'Ready'}
        </div>
      </div>
    </div>
  );
}