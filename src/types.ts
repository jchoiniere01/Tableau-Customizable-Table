export type Align = 'left' | 'center' | 'right';
export type ValueColorMode = 'none' | 'static' | 'rules' | 'field';
export type VisibilityMode = 'always' | 'rules' | 'field';

export interface ValueColorRule {
  operator: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'between';
  value?: string | number;
  value2?: string | number;
  color: string;
}

export interface VisibilityRule {
  operator: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte';
  value: string | number;
}

export interface TableColumnConfig {
  id: string;
  fieldName: string;
  label: string;
  enabled: boolean;
  width?: number;
  height?: number;

  align?: Align;

  fontFamily?: string;
  fontSize?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;

  showCellBorder?: boolean;
  cellBorderColor?: string;
  cellBorderWidth?: number;

  headerFontFamily?: string;
  headerFontSize?: number;
  headerBold?: boolean;
  headerItalic?: boolean;
  headerUnderline?: boolean;

  showHeaderBorder?: boolean;
  headerBorderColor?: string;
  headerBorderWidth?: number;

  headerBgColor?: string;
  headerTextColor?: string;
  bodyBgColor?: string;
  bodyTextColor?: string;

  sortable?: boolean;
  searchable?: boolean;

  valueColorMode?: ValueColorMode;
  staticValueColor?: string;
  valueColorField?: string;
  valueColorRules?: ValueColorRule[];

  valueBackgroundMode?: ValueColorMode;
  staticBackgroundColor?: string;
  valueBackgroundField?: string;
  valueBackgroundRules?: ValueColorRule[];

  visibilityMode?: VisibilityMode;
  visibilityField?: string;
  visibilityRules?: VisibilityRule[];

  headerWrapText?: boolean;
  wrapText?: boolean;
}

export interface TableSettings {
  worksheetName: string;
  pageSize: number;
  rowHeight?: number;
  headerRowHeight?: number;
  showGridLines?: boolean;
  gridLineColor?: string;
  gridLineWidth?: number;
  columns: TableColumnConfig[];
  headerStyle?: HeaderStyleSettings;
  bodyStyle?: TextStyleSettings;
  title?: TitleSettings;
}

export interface RenderRow {
  __rowId: string;
  [key: string]: unknown;
}

export interface TextStyleSettings {
  fontFamily?: string;
  fontSize?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  textColor?: string;
  backgroundColor?: string;
}

export interface HeaderStyleSettings extends TextStyleSettings {
  backgroundColor?: string;
}

export interface TitleSettings extends TextStyleSettings {
  enabled?: boolean;
  text?: string;
  align?: Align;
  show?: boolean;
  height?: number;
  backgroundColor?: string;
}