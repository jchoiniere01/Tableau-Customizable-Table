import { useEffect, useMemo, useState } from 'react';
import { Reorder, useDragControls } from 'motion/react';
import { loadSettings, saveSettings } from '../tableau/settings';
import type {
  Align,
  TableColumnConfig,
  TableSettings,
  ValueColorMode,
  VisibilityMode,
  ValueColorRule,
  VisibilityRule
} from '../types';

declare global {
  interface Window {
    tableau: any;
  }
}

interface DiscoveredColumn {
  fieldName: string;
  label: string;
}

const VALUE_OPERATORS: ValueColorRule['operator'][] = [
  'eq',
  'neq',
  'gt',
  'gte',
  'lt',
  'lte',
  'between'
];

const VISIBILITY_OPERATORS: VisibilityRule['operator'][] = [
  'eq',
  'neq',
  'gt',
  'gte',
  'lt',
  'lte'
];

const FONT_OPTIONS = [
  { label: 'Arial', value: 'Arial, sans-serif' },
  { label: 'Times New Roman', value: '"Times New Roman", serif' },
  { label: 'Georgia', value: 'Georgia, serif' },
  { label: 'Tahoma', value: 'Tahoma, sans-serif' },
  { label: 'Verdana', value: 'Verdana, sans-serif' },
  { label: 'Trebuchet MS', value: '"Trebuchet MS", sans-serif' },
  { label: 'Courier New', value: '"Courier New", monospace' }
];

function buildDefaultColumn(fieldName: string, index: number): TableColumnConfig {
  return {
    id: `${index}-${fieldName}`,
    fieldName,
    label: fieldName,
    enabled: true,
    width: 180,
    align: 'left',
    searchable: true,
    sortable: true,
    valueColorMode: 'static',
    staticValueColor: '#111827',
    valueColorField: '',
    valueColorRules: [],
    visibilityMode: 'always',
    visibilityField: '',
    visibilityRules: [],
    headerBgColor: '#f3f4f6',
    headerTextColor: '#111827',
    bodyBgColor: '#ffffff',
    bodyTextColor: '#111827',

    fontFamily: 'Arial, sans-serif',
    fontSize: 14,
    bold: false,
    italic: false,
    underline: false,

    headerFontFamily: 'Arial, sans-serif',
    headerFontSize: 14,
    headerBold: true,
    headerItalic: false,
    headerUnderline: false,
    wrapText: false,
    headerWrapText: false,
  };
}



function getOperatorLabel(
  op: ValueColorRule['operator'] | VisibilityRule['operator']
): string {
  switch (op) {
    case 'eq':
      return '=';
    case 'neq':
      return '!=';
    case 'gt':
      return '>';
    case 'gte':
      return '>=';
    case 'lt':
      return '<';
    case 'lte':
      return '<=';
    case 'between':
      return 'between';
    default:
      return op;
  }
}

function mergeColumns(
  discovered: DiscoveredColumn[],
  existing: TableColumnConfig[]
): TableColumnConfig[] {
  return discovered.map((col, index) => {
    const match = existing.find((c) => c.fieldName === col.fieldName);

    if (!match) {
      return buildDefaultColumn(col.fieldName, index);
    }

    return {
      ...buildDefaultColumn(col.fieldName, index),
      ...match,
      searchable: match.searchable ?? true,
      sortable: match.sortable ?? true,

      fontFamily: match.fontFamily ?? 'Arial, sans-serif',
      fontSize: match.fontSize ?? 14,
      bold: match.bold ?? false,
      italic: match.italic ?? false,
      underline: match.underline ?? false,

      headerFontFamily: match.headerFontFamily ?? 'Arial, sans-serif',
      headerFontSize: match.headerFontSize ?? 14,
      headerBold: match.headerBold ?? true,
      headerItalic: match.headerItalic ?? false,
      headerUnderline: match.headerUnderline ?? false,
      wrapText: match.wrapText ?? false,
      headerWrapText: match.headerWrapText ?? false,
      bodyBgColor: match.bodyBgColor ?? '#ffffff',
      bodyTextColor: match.bodyTextColor ?? '#111827',
    };
  });
}

interface FieldListItemProps {
  col: TableColumnConfig;
  index: number;
  isSelected: boolean;
  onSelect: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
}

function FieldListItem({
  col,
  index,
  isSelected,
  onSelect,
  onMoveUp,
  onMoveDown
}: FieldListItemProps) {
  const controls = useDragControls();

  return (
    <Reorder.Item
      as="div"
      value={col}
      dragListener={false}
      dragControls={controls}
      style={{
        position: 'relative'
      }}
    >
      <button
        type="button"
        onClick={onSelect}
        style={{
          display: 'grid',
          gridTemplateColumns: '28px 1fr auto',
          gap: 8,
          alignItems: 'center',
          width: '100%',
          padding: 12,
          border: 'none',
          borderBottom: '1px solid #e5e7eb',
          background: isSelected ? '#eff6ff' : '#ffffff',
          textAlign: 'left',
          cursor: 'pointer'
        }}
      >
        <div
          onPointerDown={(e) => controls.start(e)}
          onClick={(e) => e.stopPropagation()}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 24,
            height: 24,
            borderRadius: 4,
            color: '#6b7280',
            cursor: 'grab',
            fontSize: 16,
            lineHeight: 1
          }}
          title="Drag to reorder"
        >
          ⋮⋮
        </div>

        <div style={{ minWidth: 0 }}>
          <div
            style={{
              fontWeight: 600,
              color: '#111827',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap'
            }}
          >
            {index + 1}. {col.label || col.fieldName}
          </div>

          <div
            style={{
              fontSize: 12,
              color: '#6b7280',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap'
            }}
          >
            {col.fieldName}
          </div>

          <div
            style={{
              marginTop: 6,
              display: 'flex',
              gap: 8,
              fontSize: 12,
              color: '#6b7280',
              flexWrap: 'wrap'
            }}
          >
            <span>{col.enabled ? 'Enabled' : 'Hidden'}</span>
            <span>{col.searchable ?? true ? 'Searchable' : 'Not searchable'}</span>
            <span>{col.sortable ?? true ? 'Sortable' : 'Not sortable'}</span>
          </div>
        </div>

        <div
          style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
          onClick={(e) => e.stopPropagation()}
        >
          <button type="button" onClick={onMoveUp}>
            ↑
          </button>
          <button type="button" onClick={onMoveDown}>
            ↓
          </button>
        </div>
      </button>
    </Reorder.Item>
  );
}

export default function ConfigApp() {
  const [settings, setSettings] = useState<TableSettings>({
    worksheetName: '',
    pageSize: 250,
    rowHeight: 41,
    headerRowHeight: 45,
    showGridLines: true,
    gridLineColor: '#e5e7eb',
    gridLineWidth: 1,
    columns: [],
    title: {
      text: 'Orders Table',
      show: true,
      height: 44,
      align: 'left'
    }
  });

  const [titleText, setTitleText] = useState('');
  const [showTitle, setShowTitle] = useState(true);  

  const [titleFontFamily, setTitleFontFamily] = useState('Arial, sans-serif');
  const [titleFontSize, setTitleFontSize] = useState(16);
  const [titleBold, setTitleBold] = useState(false);
  const [titleItalic, setTitleItalic] = useState(false);
  const [titleUnderline, setTitleUnderline] = useState(false);
  const [titleTextColor, setTitleTextColor] = useState('#111827');
  const [titleBackgroundColor, setTitleBackgroundColor] = useState('#ffffff');

  const [worksheets, setWorksheets] = useState<string[]>([]);
  const [availableFields, setAvailableFields] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [discovering, setDiscovering] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selectedColumnId, setSelectedColumnId] = useState<string>('');

  useEffect(() => {
    async function init() {
      await window.tableau.extensions.initializeDialogAsync();

      const dashboard = window.tableau.extensions.dashboardContent.dashboard;
      const names = dashboard.worksheets.map((w: any) => w.name);
      setWorksheets(names);

      const existing = loadSettings();
      setSettings({
        ...existing,
        rowHeight: existing.rowHeight ?? 41,
        headerRowHeight: existing.headerRowHeight ?? 45,
        showGridLines: existing.showGridLines ?? true,
        gridLineColor: existing.gridLineColor ?? '#e5e7eb',
        gridLineWidth: existing.gridLineWidth ?? 1,
        columns: existing.columns ?? []
      });

      setTitleText(existing.title?.text ?? 'Orders Table');
      setShowTitle(existing.title?.show ?? existing.title?.enabled ?? true);
      setTitleFontFamily(existing.title?.fontFamily ?? 'Arial, sans-serif');
      setTitleFontSize(existing.title?.fontSize ?? 16);
      setTitleBold(existing.title?.bold ?? false);
      setTitleItalic(existing.title?.italic ?? false);
      setTitleUnderline(existing.title?.underline ?? false);
      setTitleTextColor(existing.title?.textColor ?? '#111827');
      setTitleBackgroundColor(existing.title?.backgroundColor ?? '#ffffff');

      setLoading(false);

      if (existing.columns.length > 0) {
        setSelectedColumnId(existing.columns[0].id);
      }

      if (existing.worksheetName) {
        const merged = await loadWorksheetColumns(
          existing.worksheetName,
          existing.columns,
          true
        );

        if (merged.length > 0) {
          setSelectedColumnId((prev) =>
            merged.some((col) => col.id === prev) ? prev : merged[0].id
          );
        }
      }
    }

    void init();
  }, []);

  async function discoverColumnsFromWorksheet(worksheetName: string) {
    const dashboard = window.tableau.extensions.dashboardContent.dashboard;
    const worksheet = dashboard.worksheets.find((w: any) => w.name === worksheetName);

    if (!worksheet) {
      throw new Error('Please select a worksheet.');
    }

    const reader = await worksheet.getSummaryDataReaderAsync(10);

    try {
      const page = await reader.getPageAsync(0);

      const discovered: DiscoveredColumn[] = page.columns.map((col: any) => ({
        fieldName: col.fieldName,
        label: col.fieldName
      }));

      return discovered;
    } finally {
      await reader.releaseAsync();
    }
  }

  async function loadWorksheetColumns(
    worksheetName: string,
    existingColumns: TableColumnConfig[],
    writeToSettingsState = true
  ) {
    const discovered = await discoverColumnsFromWorksheet(worksheetName);
    const merged = mergeColumns(discovered, existingColumns);
    const fieldNames = discovered.map((d) => d.fieldName);

    setAvailableFields(fieldNames);

    if (writeToSettingsState) {
      setSettings((prev) => ({
        ...prev,
        columns: merged
      }));
    }

    if (merged.length > 0) {
      setSelectedColumnId((prev) =>
        merged.some((col) => col.id === prev) ? prev : merged[0].id
      );
    } else {
      setSelectedColumnId('');
    }

    return merged;
  }

  async function handleLoadColumns() {
    if (!settings.worksheetName) {
      alert('Please select a worksheet first.');
      return;
    }

    setDiscovering(true);

    try {
      await loadWorksheetColumns(settings.worksheetName, settings.columns, true);
    } catch (error: any) {
      alert(error.message || 'Failed to load columns.');
    } finally {
      setDiscovering(false);
    }
  }

  async function handleSave() {
    if (!settings.worksheetName) {
      alert('Please select a worksheet.');
      return;
    }

    setSaving(true);

    try {
      let columnsToSave = settings.columns;

      if (!columnsToSave.length) {
        columnsToSave = await loadWorksheetColumns(settings.worksheetName, [], false);
      }

      const nextSettings: TableSettings = {
        ...settings,
        columns: columnsToSave,
        title: {
          ...settings.title,
          text: titleText,
          show: showTitle,
          height: settings.title?.height ?? 44,
          align: settings.title?.align ?? 'left',
          fontFamily: titleFontFamily,
          fontSize: titleFontSize,
          bold: titleBold,
          italic: titleItalic,
          underline: titleUnderline,
          textColor: titleTextColor,
          backgroundColor: titleBackgroundColor
        }
      };

      await saveSettings(nextSettings);
      window.tableau.extensions.ui.closeDialog('saved');
    } catch (error: any) {
      alert(error.message || 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  }

  function moveColumn(columnId: string, direction: 'up' | 'down') {
    setSettings((prev) => {
      const index = prev.columns.findIndex((col) => col.id === columnId);
      if (index === -1) return prev;

      const targetIndex = direction === 'up' ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= prev.columns.length) return prev;

      const nextColumns = [...prev.columns];
      const [moved] = nextColumns.splice(index, 1);
      nextColumns.splice(targetIndex, 0, moved);

      return {
        ...prev,
        columns: nextColumns
      };
    });
  }

  function updateColumn(id: string, patch: Partial<TableColumnConfig>) {
    setSettings((prev) => ({
      ...prev,
      columns: prev.columns.map((col) =>
        col.id === id ? { ...col, ...patch } : col
      )
    }));
  }

  function addBackgroundRule(columnId: string) {
    updateColumn(columnId, {
      valueBackgroundRules: [
        ...(selectedColumn?.valueBackgroundRules ?? []),
        {
          operator: 'eq',
          value: '',
          value2: '',
          color: '#ffffff'
        }
      ]
    });
  }

  function updateBackgroundRule(
    columnId: string,
    ruleIndex: number,
    patch: Partial<ValueColorRule>
  ) {
    const column = settings.columns.find((c: TableColumnConfig) => c.id === columnId);
    if (!column) return;

    const nextRules = (column.valueBackgroundRules ?? []).map(
      (rule: ValueColorRule, index: number) =>
        index === ruleIndex ? { ...rule, ...patch } : rule
    );

    updateColumn(columnId, {
      valueBackgroundRules: nextRules
    });
  }

  function removeBackgroundRule(columnId: string, ruleIndex: number) {
    const column = settings.columns.find((c: TableColumnConfig) => c.id === columnId);
    if (!column) return;

    updateColumn(columnId, {
      valueBackgroundRules: (column.valueBackgroundRules ?? []).filter(
        (_rule: ValueColorRule, index: number) => index !== ruleIndex
      )
    });
  }

  function addValueRule(columnId: string) {
    setSettings((prev) => ({
      ...prev,
      columns: prev.columns.map((col) =>
        col.id === columnId
          ? {
              ...col,
              valueColorRules: [
                ...(col.valueColorRules ?? []),
                { operator: 'eq', value: '', color: '#111827' }
              ]
            }
          : col
      )
    }));
  }

  function updateValueRule(
    columnId: string,
    index: number,
    patch: Partial<ValueColorRule>
  ) {
    setSettings((prev) => ({
      ...prev,
      columns: prev.columns.map((col) => {
        if (col.id !== columnId) return col;
        const nextRules = [...(col.valueColorRules ?? [])];
        nextRules[index] = { ...nextRules[index], ...patch };
        return { ...col, valueColorRules: nextRules };
      })
    }));
  }

  function removeValueRule(columnId: string, index: number) {
    setSettings((prev) => ({
      ...prev,
      columns: prev.columns.map((col) => {
        if (col.id !== columnId) return col;
        return {
          ...col,
          valueColorRules: (col.valueColorRules ?? []).filter((_, i) => i !== index)
        };
      })
    }));
  }

  function addVisibilityRule(columnId: string) {
    setSettings((prev) => ({
      ...prev,
      columns: prev.columns.map((col) =>
        col.id === columnId
          ? {
              ...col,
              visibilityRules: [
                ...(col.visibilityRules ?? []),
                { operator: 'eq', value: '' }
              ]
            }
          : col
      )
    }));
  }

  function updateVisibilityRule(
    columnId: string,
    index: number,
    patch: Partial<VisibilityRule>
  ) {
    setSettings((prev) => ({
      ...prev,
      columns: prev.columns.map((col) => {
        if (col.id !== columnId) return col;
        const nextRules = [...(col.visibilityRules ?? [])];
        nextRules[index] = { ...nextRules[index], ...patch };
        return { ...col, visibilityRules: nextRules };
      })
    }));
  }

  function removeVisibilityRule(columnId: string, index: number) {
    setSettings((prev) => ({
      ...prev,
      columns: prev.columns.map((col) => {
        if (col.id !== columnId) return col;
        return {
          ...col,
          visibilityRules: (col.visibilityRules ?? []).filter((_, i) => i !== index)
        };
      })
    }));
  }

  const displayColumns = useMemo(() => {
    return [...settings.columns];
  }, [settings.columns]);

  const selectedColumn = useMemo(() => {
    return displayColumns.find((col) => col.id === selectedColumnId) ?? null;
  }, [displayColumns, selectedColumnId]);

  if (loading) {
    return <div style={{ padding: 16 }}>Loading...</div>;
  }

  return (
    <div
      style={{
        padding: 16,
        fontFamily: 'Arial, sans-serif',
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
        background: '#ffffff'
      }}
    >
      <h2 style={{ margin: 0 }}>Configure Table</h2>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
          gap: 16,
          padding: 12,
          border: '1px solid #d1d5db',
          borderRadius: 8,
          alignItems: 'start'
        }}
      >
        <div
          style={{
            minWidth: 0,
            display: 'grid',
            gap: 12,
            paddingRight: 12,
            borderRight: '1px solid #e5e7eb'
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 700, color: '#374151' }}>
            Table Settings
          </div>

          <div>
            <label style={{ display: 'block', marginBottom: 4 }}>Worksheet</label>
            <select
              value={settings.worksheetName}
              onChange={(e) => {
                const nextWorksheet = e.target.value;
                setAvailableFields([]);
                setSelectedColumnId('');
                setSettings((prev) => ({
                  ...prev,
                  worksheetName: nextWorksheet,
                  columns: []
                }));
              }}
              style={{ width: '100%', padding: 8, boxSizing: 'border-box' }}
            >
              <option value="">Select worksheet</option>
              {worksheets.map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ display: 'block', marginBottom: 4 }}>Page Size</label>
            <select
              value={settings.pageSize}
              onChange={(e) =>
                setSettings((prev) => ({
                  ...prev,
                  pageSize: Number(e.target.value)
                }))
              }
              style={{ width: '100%', padding: 8, boxSizing: 'border-box' }}
            >
              <option value={100}>100</option>
              <option value={250}>250</option>
              <option value={500}>500</option>
            </select>
          </div>

          <label>
            <input
              type="checkbox"
              checked={settings.showGridLines ?? true}
              onChange={(e) =>
                setSettings((prev) => ({
                  ...prev,
                  showGridLines: e.target.checked
                }))
              }
            />{' '}
            Show Grid Lines
          </label>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
              gap: 8
            }}
          >
            <div style={{ minWidth: 0 }}>
              <label style={{ display: 'block', marginBottom: 4 }}>Row Height</label>
              <input
                type="number"
                min={24}
                max={120}
                value={settings.rowHeight ?? 41}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    rowHeight: Number(e.target.value) || 41
                  }))
                }
                style={{ width: '100%', padding: 8, boxSizing: 'border-box' }}
              />
            </div>

            <div style={{ minWidth: 0 }}>
              <label style={{ display: 'block', marginBottom: 4 }}>Header Height</label>
              <input
                type="number"
                min={24}
                max={120}
                value={settings.headerRowHeight ?? 45}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    headerRowHeight: Number(e.target.value) || 45
                  }))
                }
                style={{ width: '100%', padding: 8, boxSizing: 'border-box' }}
              />
            </div>

            <div style={{ minWidth: 0 }}>
              <label style={{ display: 'block', marginBottom: 4 }}>Grid Line Width</label>
              <input
                type="number"
                min={0}
                max={6}
                value={settings.gridLineWidth ?? 1}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    gridLineWidth: Number(e.target.value) || 0
                  }))
                }
                style={{ width: '100%', padding: 8, boxSizing: 'border-box' }}
              />
            </div>

            <div style={{ minWidth: 0 }}>
              <label style={{ display: 'block', marginBottom: 4 }}>Grid Line Color</label>
              <input
                type="color"
                value={settings.gridLineColor ?? '#e5e7eb'}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    gridLineColor: e.target.value
                  }))
                }
                style={{ width: '100%', height: 38, boxSizing: 'border-box' }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" onClick={handleLoadColumns} disabled={discovering}>
              {discovering ? 'Loading Fields...' : 'Load / Refresh Fields'}
            </button>

            <button type="button" onClick={handleSave} disabled={saving}>
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </div>

        <div
          style={{
            minWidth: 0,
            display: 'grid',
            gap: 12,
            paddingLeft: 12
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 700, color: '#374151' }}>
            Title Settings
          </div>

          <div>
            <label style={{ display: 'block', marginBottom: 4 }}>Title</label>
            <input
              type="text"
              value={titleText}
              onChange={(e) => setTitleText(e.target.value)}
              style={{ width: '100%', padding: 8, boxSizing: 'border-box' }}
              placeholder="Orders Table"
            />
          </div>

          <label>
            <input
              type="checkbox"
              checked={showTitle}
              onChange={(e) => setShowTitle(e.target.checked)}
            />{' '}
            Show Title
          </label>

          <div
            style={{
              borderTop: '1px solid #e5e7eb',
              paddingTop: 12,
              display: 'grid',
              gap: 8
            }}
          >
            <div style={{ fontWeight: 600 }}>Title Style</div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'minmax(0, 1fr) 120px',
                gap: 8
              }}
            >
              <div style={{ minWidth: 0 }}>
                <label style={{ display: 'block', marginBottom: 4 }}>Font Family</label>
                <select
                  value={titleFontFamily}
                  onChange={(e) => setTitleFontFamily(e.target.value)}
                  style={{ width: '100%', padding: 8, boxSizing: 'border-box' }}
                >
                  {FONT_OPTIONS.map((font) => (
                    <option key={font.value} value={font.value}>
                      {font.label}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ minWidth: 0 }}>
                <label style={{ display: 'block', marginBottom: 4 }}>Font Size</label>
                <input
                  type="number"
                  min={8}
                  max={36}
                  value={titleFontSize}
                  onChange={(e) => setTitleFontSize(Number(e.target.value) || 16)}
                  style={{ width: '100%', padding: 8, boxSizing: 'border-box' }}
                />
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                gap: 8
              }}
            >
              <label>
                <input
                  type="checkbox"
                  checked={titleBold}
                  onChange={(e) => setTitleBold(e.target.checked)}
                />{' '}
                Bold
              </label>

              <label>
                <input
                  type="checkbox"
                  checked={titleItalic}
                  onChange={(e) => setTitleItalic(e.target.checked)}
                />{' '}
                Italic
              </label>

              <label>
                <input
                  type="checkbox"
                  checked={titleUnderline}
                  onChange={(e) => setTitleUnderline(e.target.checked)}
                />{' '}
                Underline
              </label>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: 8
              }}
            >
              <div style={{ minWidth: 0 }}>
                <label style={{ display: 'block', marginBottom: 4 }}>Text Color</label>
                <input
                  type="color"
                  value={titleTextColor}
                  onChange={(e) => setTitleTextColor(e.target.value)}
                  style={{ width: '100%', height: 40, boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ minWidth: 0 }}>
                <label style={{ display: 'block', marginBottom: 4 }}>Background Color</label>
                <input
                  type="color"
                  value={titleBackgroundColor}
                  onChange={(e) => setTitleBackgroundColor(e.target.value)}
                  style={{ width: '100%', height: 40, boxSizing: 'border-box' }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {!displayColumns.length ? (
        <div
          style={{
            color: '#6b7280',
            border: '1px solid #d1d5db',
            borderRadius: 8,
            padding: 16
          }}
        >
          Select a worksheet and click “Load / Refresh Fields”.
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '320px minmax(0, 1fr)',
            gap: 16,
            alignItems: 'start'
          }}
        >
          <div
            style={{
              border: '1px solid #d1d5db',
              borderRadius: 8,
              overflow: 'hidden'
            }}
          >
            <div
              style={{
                padding: 12,
                borderBottom: '1px solid #e5e7eb',
                fontWeight: 600,
                background: '#f9fafb'
              }}
            >
              Fields and Order
            </div>

            <Reorder.Group
              axis="y"
              as="div"
              values={displayColumns}
              onReorder={(newOrder) => {
                setSettings((prev) => ({
                  ...prev,
                  columns: newOrder
                }));
              }}
              style={{
                display: 'grid'
              }}
            >
              {displayColumns.map((col, index) => (
                <FieldListItem
                  key={col.id}
                  col={col}
                  index={index}
                  isSelected={col.id === selectedColumnId}
                  onSelect={() => setSelectedColumnId(col.id)}
                  onMoveUp={() => moveColumn(col.id, 'up')}
                  onMoveDown={() => moveColumn(col.id, 'down')}
                />
              ))}
            </Reorder.Group>
          </div>

          <div
            style={{
              border: '1px solid #d1d5db',
              borderRadius: 8,
              padding: 16,
              display: 'grid',
              gap: 12
            }}
          >
            {!selectedColumn ? (
              <div style={{ color: '#6b7280' }}>Select a field to edit its settings.</div>
            ) : (
              <>
                <div>
                  <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 4 }}>
                    Editing field
                  </div>
                  <div style={{ fontSize: 18, fontWeight: 700 }}>
                    {selectedColumn.fieldName}
                  </div>
                </div>

                <label>
                  <input
                    type="checkbox"
                    checked={selectedColumn.enabled}
                    onChange={(e) =>
                      updateColumn(selectedColumn.id, { enabled: e.target.checked })
                    }
                  />{' '}
                  Enabled
                </label>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 120px 120px',
                    gap: 8
                  }}
                >
                  <div>
                    <label style={{ display: 'block', marginBottom: 4 }}>Label</label>
                    <input
                      type="text"
                      value={selectedColumn.label}
                      onChange={(e) =>
                        updateColumn(selectedColumn.id, { label: e.target.value })
                      }
                      style={{ width: '100%', padding: 8 }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', marginBottom: 4 }}>Width</label>
                    <input
                      type="number"
                      value={selectedColumn.width ?? 180}
                      onChange={(e) =>
                        updateColumn(selectedColumn.id, {
                          width: Number(e.target.value) || 180
                        })
                      }
                      style={{ width: '100%', padding: 8 }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', marginBottom: 4 }}>Align</label>
                    <select
                      value={selectedColumn.align ?? 'left'}
                      onChange={(e) =>
                        updateColumn(selectedColumn.id, {
                          align: e.target.value as Align
                        })
                      }
                      style={{ width: '100%', padding: 8 }}
                    >
                      <option value="left">left</option>
                      <option value="center">center</option>
                      <option value="right">right</option>
                    </select>
                  </div>
                </div>

                <div
                  style={{
                    borderTop: '1px solid #e5e7eb',
                    paddingTop: 12,
                    display: 'grid',
                    gap: 8
                  }}
                >
                  <div style={{ fontWeight: 600 }}>Header Font</div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 120px)',
                      gap: 8
                    }}
                  >
                    <div>
                      <label style={{ display: 'block', marginBottom: 4 }}>Font Family</label>
                      <select
                        value={selectedColumn.headerFontFamily ?? 'Arial, sans-serif'}
                        onChange={(e) =>
                          updateColumn(selectedColumn.id, {
                            headerFontFamily: e.target.value
                          })
                        }
                        style={{ width: '100%', padding: 8, boxSizing: 'border-box' }}
                      >
                        {FONT_OPTIONS.map((font) => (
                          <option key={font.value} value={font.value}>
                            {font.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label style={{ display: 'block', marginBottom: 4 }}>Font Size</label>
                      <input
                        type="number"
                        min={8}
                        max={36}
                        value={selectedColumn.headerFontSize ?? 14}
                        onChange={(e) =>
                          updateColumn(selectedColumn.id, {
                            headerFontSize: Number(e.target.value) || 14
                          })
                        }
                        style={{ width: '100%', padding: 8, boxSizing: 'border-box' }}
                      />
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                      gap: 8
                    }}
                  >
                    <label>
                      <input
                        type="checkbox"
                        checked={selectedColumn.headerBold ?? true}
                        onChange={(e) =>
                          updateColumn(selectedColumn.id, { headerBold: e.target.checked })
                        }
                      />{' '}
                      Bold
                    </label>

                    <label>
                      <input
                        type="checkbox"
                        checked={selectedColumn.headerItalic ?? false}
                        onChange={(e) =>
                          updateColumn(selectedColumn.id, { headerItalic: e.target.checked })
                        }
                      />{' '}
                      Italic
                    </label>

                    <label>
                      <input
                        type="checkbox"
                        checked={selectedColumn.headerUnderline ?? false}
                        onChange={(e) =>
                          updateColumn(selectedColumn.id, { headerUnderline: e.target.checked })
                        }
                      />{' '}
                      Underline
                    </label>

                    <label>
                      <input
                        type="checkbox"
                        checked={selectedColumn.headerWrapText ?? false}
                        onChange={(e) =>
                          updateColumn(selectedColumn.id, { headerWrapText: e.target.checked })
                        }
                      />{' '}
                      Wrap Text
                    </label>
                  </div>
                </div>

                <div
                  style={{
                    borderTop: '1px solid #e5e7eb',
                    paddingTop: 12,
                    display: 'grid',
                    gap: 8
                  }}
                >
                  <div style={{ fontWeight: 600 }}>Body Font</div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 120px)',
                      gap: 8
                    }}
                  >
                    <div>
                      <label style={{ display: 'block', marginBottom: 4 }}>Font Family</label>
                      <select
                        value={selectedColumn.fontFamily ?? 'Arial, sans-serif'}
                        onChange={(e) =>
                          updateColumn(selectedColumn.id, {
                            fontFamily: e.target.value
                          })
                        }
                        style={{ width: '100%', padding: 8 }}
                      >
                        {FONT_OPTIONS.map((font) => (
                          <option key={font.value} value={font.value}>
                            {font.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label style={{ display: 'block', marginBottom: 4 }}>Font Size</label>
                      <input
                        type="number"
                        min={8}
                        max={36}
                        value={selectedColumn.fontSize ?? 14}
                        onChange={(e) =>
                          updateColumn(selectedColumn.id, {
                            fontSize: Number(e.target.value) || 14
                          })
                        }
                        style={{ width: '100%', padding: 8, boxSizing: 'border-box' }}
                      />
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                      gap: 8
                    }}
                  >
                    <label>
                      <input
                        type="checkbox"
                        checked={selectedColumn.bold ?? false}
                        onChange={(e) =>
                          updateColumn(selectedColumn.id, { bold: e.target.checked })
                        }
                      />{' '}
                      Bold
                    </label>

                    <label>
                      <input
                        type="checkbox"
                        checked={selectedColumn.italic ?? false}
                        onChange={(e) =>
                          updateColumn(selectedColumn.id, { italic: e.target.checked })
                        }
                      />{' '}
                      Italic
                    </label>

                    <label>
                      <input
                        type="checkbox"
                        checked={selectedColumn.underline ?? false}
                        onChange={(e) =>
                          updateColumn(selectedColumn.id, { underline: e.target.checked })
                        }
                      />{' '}
                      Underline
                    </label>

                     <label>
                        <input
                          type="checkbox"
                          checked={selectedColumn.wrapText ?? false}
                          onChange={(e) =>
                            updateColumn(selectedColumn.id, { wrapText: e.target.checked })
                          }
                        />{' '}
                        Wrap Text
                      </label>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <label>
                    <input
                      type="checkbox"
                      checked={selectedColumn.searchable ?? true}
                      onChange={(e) =>
                        updateColumn(selectedColumn.id, {
                          searchable: e.target.checked
                        })
                      }
                    />{' '}
                    Searchable
                  </label>

                  <label>
                    <input
                      type="checkbox"
                      checked={selectedColumn.sortable ?? true}
                      onChange={(e) =>
                        updateColumn(selectedColumn.id, {
                          sortable: e.target.checked
                        })
                      }
                    />{' '}
                    Sortable
                  </label>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <div>
                    <label style={{ display: 'block', marginBottom: 4 }}>
                      Header Background
                    </label>
                    <input
                      type="color"
                      value={selectedColumn.headerBgColor ?? '#f3f4f6'}
                      onChange={(e) =>
                        updateColumn(selectedColumn.id, {
                          headerBgColor: e.target.value
                        })
                      }
                      style={{ width: '100%', height: 40 }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', marginBottom: 4 }}>
                      Header Text Color
                    </label>
                    <input
                      type="color"
                      value={selectedColumn.headerTextColor ?? '#111827'}
                      onChange={(e) =>
                        updateColumn(selectedColumn.id, {
                          headerTextColor: e.target.value
                        })
                      }
                      style={{ width: '100%', height: 40 }}
                    />
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', marginBottom: 4 }}>Value Color Mode</label>
                  <select
                    value={selectedColumn.valueColorMode}
                    onChange={(e) =>
                      updateColumn(selectedColumn.id, {
                        valueColorMode: e.target.value as ValueColorMode
                      })
                    }
                    style={{ width: '100%', padding: 8 }}
                  >
                    <option value="static">Static</option>
                    <option value="field">Field</option>
                    <option value="rules">Rules</option>
                  </select>
                </div>

                {selectedColumn.valueColorMode === 'static' && (
                  <div>
                    <label style={{ display: 'block', marginBottom: 4 }}>
                      Static Value Color
                    </label>
                    <input
                      type="color"
                      value={selectedColumn.staticValueColor ?? '#111827'}
                      onChange={(e) =>
                        updateColumn(selectedColumn.id, {
                          staticValueColor: e.target.value
                        })
                      }
                      style={{ width: '100%', height: 40 }}
                    />
                  </div>
                )}

                {selectedColumn.valueColorMode === 'field' && (
                  <div>
                    <label style={{ display: 'block', marginBottom: 4 }}>
                      Value Color Field
                    </label>
                    <select
                      value={selectedColumn.valueColorField ?? ''}
                      onChange={(e) =>
                        updateColumn(selectedColumn.id, {
                          valueColorField: e.target.value
                        })
                      }
                      style={{ width: '100%', padding: 8 }}
                    >
                      <option value="">Select field</option>
                      {availableFields.map((field) => (
                        <option key={field} value={field}>
                          {field}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {selectedColumn.valueColorMode === 'rules' && (
                  <div
                    style={{
                      border: '1px solid #e5e7eb',
                      borderRadius: 6,
                      padding: 10,
                      display: 'grid',
                      gap: 8
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center'
                      }}
                    >
                      <strong>Value Color Rules</strong>
                      <button type="button" onClick={() => addValueRule(selectedColumn.id)}>
                        Add Rule
                      </button>
                    </div>

                    {(selectedColumn.valueColorRules ?? []).length === 0 ? (
                      <div style={{ color: '#6b7280' }}>No value color rules defined.</div>
                    ) : (
                      (selectedColumn.valueColorRules ?? []).map((rule, ruleIndex) => (
                        <div
                          key={`${selectedColumn.id}-value-rule-${ruleIndex}`}
                          style={{
                            display: 'grid',
                            gridTemplateColumns: '120px 1fr 1fr 100px 80px',
                            gap: 8,
                            alignItems: 'end'
                          }}
                        >
                          <div>
                            <label style={{ display: 'block', marginBottom: 4 }}>
                              Operator
                            </label>
                            <select
                              value={rule.operator}
                              onChange={(e) =>
                                updateValueRule(selectedColumn.id, ruleIndex, {
                                  operator: e.target.value as ValueColorRule['operator']
                                })
                              }
                              style={{ width: '100%', padding: 8 }}
                            >
                              {VALUE_OPERATORS.map((op) => (
                                <option key={op} value={op}>
                                  {getOperatorLabel(op)}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label style={{ display: 'block', marginBottom: 4 }}>Value</label>
                            <input
                              type="text"
                              value={rule.value ?? ''}
                              onChange={(e) =>
                                updateValueRule(selectedColumn.id, ruleIndex, {
                                  value: e.target.value
                                })
                              }
                              style={{ width: '100%', padding: 8 }}
                            />
                          </div>

                          <div>
                            <label style={{ display: 'block', marginBottom: 4 }}>
                              Value 2
                            </label>
                            <input
                              type="text"
                              value={rule.value2 ?? ''}
                              disabled={rule.operator !== 'between'}
                              onChange={(e) =>
                                updateValueRule(selectedColumn.id, ruleIndex, {
                                  value2: e.target.value
                                })
                              }
                              style={{ width: '100%', padding: 8 }}
                            />
                          </div>

                          <div>
                            <label style={{ display: 'block', marginBottom: 4 }}>Color</label>
                            <input
                              type="color"
                              value={rule.color}
                              onChange={(e) =>
                                updateValueRule(selectedColumn.id, ruleIndex, {
                                  color: e.target.value
                                })
                              }
                              style={{ width: '100%', height: 40 }}
                            />
                          </div>

                          <button
                            type="button"
                            onClick={() => removeValueRule(selectedColumn.id, ruleIndex)}
                          >
                            Remove
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}

                <div>
                  <label style={{ display: 'block', marginBottom: 4 }}>Value Background Mode</label>
                  <select
                    value={selectedColumn.valueBackgroundMode ?? 'none'}
                    onChange={(e) =>
                      updateColumn(selectedColumn.id, {
                        valueBackgroundMode: e.target.value as ValueColorMode
                      })
                    }
                    style={{ width: '100%', padding: 8 }}
                  >
                    <option value="none">None</option>
                    <option value="static">Static</option>
                    <option value="field">Field</option>
                    <option value="rules">Rules</option>
                  </select>
                </div>

                {selectedColumn.valueBackgroundMode === 'static' && (
                  <div>
                    <label style={{ display: 'block', marginBottom: 4 }}>
                      Static Background Color
                    </label>
                    <input
                      type="color"
                      value={selectedColumn.staticBackgroundColor ?? '#ffffff'}
                      onChange={(e) =>
                        updateColumn(selectedColumn.id, {
                          staticBackgroundColor: e.target.value
                        })
                      }
                      style={{ width: '100%', height: 40 }}
                    />
                  </div>
                )}

                {selectedColumn.valueBackgroundMode === 'field' && (
                  <div>
                    <label style={{ display: 'block', marginBottom: 4 }}>
                      Background Color Field
                    </label>
                    <select
                      value={selectedColumn.valueBackgroundField ?? ''}
                      onChange={(e) =>
                        updateColumn(selectedColumn.id, {
                          valueBackgroundField: e.target.value
                        })
                      }
                      style={{ width: '100%', padding: 8 }}
                    >
                      <option value="">Select field</option>
                      {availableFields.map((field) => (
                        <option key={field} value={field}>
                          {field}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {selectedColumn.valueBackgroundMode === 'rules' && (
                  <div
                    style={{
                      border: '1px solid #e5e7eb',
                      borderRadius: 6,
                      padding: 10,
                      display: 'grid',
                      gap: 8
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center'
                      }}
                    >
                      <strong>Background Color Rules</strong>
                      <button
                        type="button"
                        onClick={() => addBackgroundRule(selectedColumn.id)}
                      >
                        Add Rule
                      </button>
                    </div>

                    {(selectedColumn.valueBackgroundRules ?? []).length === 0 ? (
                      <div style={{ color: '#6b7280' }}>No background color rules defined.</div>
                    ) : (
                      (selectedColumn.valueBackgroundRules ?? []).map((rule, ruleIndex) => (
                        <div
                          key={`${selectedColumn.id}-background-rule-${ruleIndex}`}
                          style={{
                            display: 'grid',
                            gridTemplateColumns: '120px 1fr 1fr 100px 80px',
                            gap: 8,
                            alignItems: 'end'
                          }}
                        >
                          <div>
                            <label style={{ display: 'block', marginBottom: 4 }}>
                              Operator
                            </label>
                            <select
                              value={rule.operator}
                              onChange={(e) =>
                                updateBackgroundRule(selectedColumn.id, ruleIndex, {
                                  operator: e.target.value as ValueColorRule['operator']
                                })
                              }
                              style={{ width: '100%', padding: 8 }}
                            >
                              {VALUE_OPERATORS.map((op) => (
                                <option key={op} value={op}>
                                  {getOperatorLabel(op)}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label style={{ display: 'block', marginBottom: 4 }}>Value</label>
                            <input
                              type="text"
                              value={rule.value ?? ''}
                              onChange={(e) =>
                                updateBackgroundRule(selectedColumn.id, ruleIndex, {
                                  value: e.target.value
                                })
                              }
                              style={{ width: '100%', padding: 8 }}
                            />
                          </div>

                          <div>
                            <label style={{ display: 'block', marginBottom: 4 }}>
                              Value 2
                            </label>
                            <input
                              type="text"
                              value={rule.value2 ?? ''}
                              disabled={rule.operator !== 'between'}
                              onChange={(e) =>
                                updateBackgroundRule(selectedColumn.id, ruleIndex, {
                                  value2: e.target.value
                                })
                              }
                              style={{ width: '100%', padding: 8 }}
                            />
                          </div>

                          <div>
                            <label style={{ display: 'block', marginBottom: 4 }}>Color</label>
                            <input
                              type="color"
                              value={rule.color}
                              onChange={(e) =>
                                updateBackgroundRule(selectedColumn.id, ruleIndex, {
                                  color: e.target.value
                                })
                              }
                              style={{ width: '100%', height: 40 }}
                            />
                          </div>

                          <button
                            type="button"
                            onClick={() => removeBackgroundRule(selectedColumn.id, ruleIndex)}
                          >
                            Remove
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}

                <div>
                  <label style={{ display: 'block', marginBottom: 4 }}>Visibility Mode</label>
                  <select
                    value={selectedColumn.visibilityMode}
                    onChange={(e) =>
                      updateColumn(selectedColumn.id, {
                        visibilityMode: e.target.value as VisibilityMode
                      })
                    }
                    style={{ width: '100%', padding: 8 }}
                  >
                    <option value="always">Always</option>
                    <option value="field">Field</option>
                    <option value="rules">Rules</option>
                  </select>
                </div>

                {selectedColumn.visibilityMode === 'field' && (
                  <div>
                    <label style={{ display: 'block', marginBottom: 4 }}>
                      Visibility Field
                    </label>
                    <select
                      value={selectedColumn.visibilityField ?? ''}
                      onChange={(e) =>
                        updateColumn(selectedColumn.id, {
                          visibilityField: e.target.value
                        })
                      }
                      style={{ width: '100%', padding: 8 }}
                    >
                      <option value="">Select field</option>
                      {availableFields.map((field) => (
                        <option key={field} value={field}>
                          {field}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {selectedColumn.visibilityMode === 'rules' && (
                  <div
                    style={{
                      border: '1px solid #e5e7eb',
                      borderRadius: 6,
                      padding: 10,
                      display: 'grid',
                      gap: 8
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center'
                      }}
                    >
                      <strong>Visibility Rules</strong>
                      <button
                        type="button"
                        onClick={() => addVisibilityRule(selectedColumn.id)}
                      >
                        Add Rule
                      </button>
                    </div>

                    {(selectedColumn.visibilityRules ?? []).length === 0 ? (
                      <div style={{ color: '#6b7280' }}>No visibility rules defined.</div>
                    ) : (
                      (selectedColumn.visibilityRules ?? []).map((rule, ruleIndex) => (
                        <div
                          key={`${selectedColumn.id}-visibility-rule-${ruleIndex}`}
                          style={{
                            display: 'grid',
                            gridTemplateColumns: '160px 1fr 80px',
                            gap: 8,
                            alignItems: 'end'
                          }}
                        >
                          <div>
                            <label style={{ display: 'block', marginBottom: 4 }}>
                              Operator
                            </label>
                            <select
                              value={rule.operator}
                              onChange={(e) =>
                                updateVisibilityRule(selectedColumn.id, ruleIndex, {
                                  operator: e.target.value as VisibilityRule['operator']
                                })
                              }
                              style={{ width: '100%', padding: 8 }}
                            >
                              {VISIBILITY_OPERATORS.map((op) => (
                                <option key={op} value={op}>
                                  {getOperatorLabel(op)}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label style={{ display: 'block', marginBottom: 4 }}>Value</label>
                            <input
                              type="text"
                              value={rule.value ?? ''}
                              onChange={(e) =>
                                updateVisibilityRule(selectedColumn.id, ruleIndex, {
                                  value: e.target.value
                                })
                              }
                              style={{ width: '100%', padding: 8 }}
                            />
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              removeVisibilityRule(selectedColumn.id, ruleIndex)
                            }
                          >
                            Remove
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}