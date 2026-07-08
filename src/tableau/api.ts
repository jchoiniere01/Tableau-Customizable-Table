import type { RenderRow } from '../types';
declare global {
  interface Window {
    tableau: any;
  }
}

declare global {
  interface Window {
    tableau: any;
  }
}

export async function openConfigDialog(): Promise<string> {
  const popupUrl = `${window.location.origin}/config.html`;
  return window.tableau.extensions.ui.displayDialogAsync(popupUrl, 'open', {
    height: 700,
    width: 1000
  });
}

export async function fetchSummaryPage(
  worksheetName: string,
  pageSize: number,
  pageNumber: number
): Promise<{ rows: RenderRow[]; totalRows: number; totalPages: number }> {
  const dashboard = window.tableau.extensions.dashboardContent.dashboard;
  const worksheet = dashboard.worksheets.find((w: any) => w.name === worksheetName);

  if (!worksheet) {
    throw new Error(`Worksheet not found: ${worksheetName}`);
  }

  const reader = await worksheet.getSummaryDataReaderAsync(pageSize);

  try {
    const page = await reader.getPageAsync(pageNumber);
    const fieldNames = page.columns.map((c: any) => c.fieldName);

    const rows: RenderRow[] = page.data.map((row: any[], idx: number) => {
      const mapped: RenderRow = { __rowId: `${pageNumber}-${idx}` };
      row.forEach((cell, i) => {
        mapped[fieldNames[i]] = cell?.formattedValue ?? cell?.value ?? null;
      });
      return mapped;
    });

    return {
      rows,
      totalRows: reader.totalRowCount,
      totalPages: reader.pageCount
    };
  } finally {
    await reader.releaseAsync();
  }
}