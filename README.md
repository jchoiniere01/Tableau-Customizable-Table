# VizLib-Style Table Extension

A configurable Tableau dashboard extension — built with React, TypeScript, and Vite — that replicates VizLib/Qlik-style pivot and straight-table functionality inside Tableau. It reads data from a source worksheet via the Tableau Extensions API and renders a fully customizable, virtualized table with per-column styling, conditional formatting, and full-dataset Excel export.

## Project Summary

Tableau's native table objects are limited when it comes to per-column styling, conditional formatting, and true full-dataset export. This extension fills that gap: it connects to a worksheet using `getSummaryDataReaderAsync` / the reader-based paging model, renders rows and columns as a custom table (with optional pivot mode), and lets end users control layout, styling, and visibility entirely through an in-extension configuration UI — with settings persisted to the workbook via `tableau.extensions.settings`.

## Key Features

- **Full-dataset Excel export (SheetJS)** — the export button hydrates every remaining data chunk before generating the file, so downloads always contain the complete dataset, not just the rows currently rendered on screen. Straight-table exports always include the full report; pivot-table exports can be exported either fully expanded or as raw/straight data.
- **Custom configuration settings** — a "Configure" panel exposes a persistable `TableSettings` object covering:
  - Worksheet/field selection and column ordering (drag and drop)
  - Table title bar with independent style controls
  - Header vs. body font styling (font family, size, bold/italic/underline)
  - Wrap text, per-column width, height, and alignment
  - Grid line (cell border) visibility controls
  - Conditional visibility rules (hide/show columns or rows based on values)
  - Conditional value color rules (highlight cells based on data conditions)
  - Search and sort per column
- **Chunked loading & virtualization** — initial load of 15,000 rows with 5,000-row incremental appends near scroll bottom, paired with row virtualization for smooth scrolling on large datasets.
- **Dual build path** — `app.tsx` targets current Tableau Extensions API behavior; `app.latest.tsx` is maintained for compatibility with 2024.1+ / newer API surfaces.

## Tech Stack

- React + TypeScript
- Vite
- Framer Motion (UI transitions)
- SheetJS (`xlsx`) for Excel export
- Tableau Extensions API (dashboard extension)

## Installation

### Prerequisites

- Node.js and npm
- Tableau Desktop or Tableau Server/Cloud with dashboard extensions enabled

### Setup

```bash
npm install
npm run dev       # start the local dev server (default Vite port)
```

```bash
npm run build      # production build to dist/
npm run preview    # preview the production build locally
```

### Loading the extension in Tableau

1. Point the extension manifest (`.trex`) `<SourceLocation>` at your dev server URL (e.g. `http://localhost:5173`) for local development, or at the hosted `dist/` build for production.
2. In Tableau, drag an **Extension** object onto a dashboard and choose **My Extensions** → select the `.trex` file.
3. Grant full data access when prompted — required for reading complete worksheet data and for settings persistence.

## Usage Guide — Export Interface

1. Select the source worksheet the extension should read from.
2. Click **Load / Refresh Fields** to pull in available dimensions and measures.
3. Use the **Configure** panel to set table settings, title settings, and per-column settings (styling, visibility, conditional color rules).
4. Reorder fields via drag-and-drop in the field list; adjust font styling, wrapping, alignment, sorting, and search as needed.
5. Click **Export to Excel** to download the dataset.
6. Exported columns and headers reflect your current column configuration — hidden columns are excluded, and custom display labels are used instead of raw field names.

## Configuration Settings

Settings are held in a `TableSettings` object and persisted at the workbook level using `tableau.extensions.settings` (`get`/`set` + `saveAsync`), so configuration survives closing and reopening the workbook. Key settings groups:

- **Table-level**: title text/style, grid lines, wrap text defaults
- **Column-level**: display label, width, alignment, header/value colors, visibility rule, value color rules
- **Export-level**: full dataset vs. currently shown data, pivot export mode (expanded vs. raw)

## Troubleshooting (Configuration Settings)

- **Changes to Configure panel don't survive a workbook reload** — confirm the settings-saving code actually calls `tableau.extensions.settings.saveAsync()` after `settings.set(...)`; `set()` alone only updates the in-memory settings object and does not persist it.
- **Configure panel content is cut off or the modal scrolls awkwardly on smaller screens** — the settings panel uses a fixed `maxHeight` with `overflowY: auto`; if you've added new setting groups (e.g. more conditional rules), verify the panel's max-height/scroll container still wraps all new controls rather than letting them overflow the modal bounds.
- **Settings don't match between `app.tsx` and `app.latest.tsx`** — the two entry points are maintained in parallel for different Tableau API versions; a setting added to one must be mirrored in the other or it will silently be unavailable on the non-updated version.
- **Noticeable slowdown after enabling wrap text or additional formatting on large datasets** — this is a known interaction between virtualization and dynamic row heights; wrapped text can force per-row height recalculation. Reducing wrap usage or fixing row height can mitigate this while a longer-term fix is in progress.
- **Exported file is missing rows** — verify `hydrateAllRows` (or equivalent full-hydration step) completes before the Excel file is generated; if the export runs against partially loaded state, only the currently loaded chunk will be exported instead of the full dataset.
- **Conditional color/visibility rules not applying** — check that the rule's target field name matches the current column's `fieldName` exactly; renaming a display label does not rename the underlying field the rule matches against.

## Folder Structure

## Project Structure

```text
tableau-vizlib-table/
├── public/                     # Static public assets
├── src/
│   ├── assets/                 # App images and static assets
│   ├── components/
│   │   └── DataTable.tsx       # Main virtualized table component and export logic
│   ├── dialog/
│   │   ├── config-main.tsx     # Dialog entry point
│   │   └── ConfigApp.tsx       # Table configuration UI
│   ├── tableau/
│   │   ├── api.ts              # Tableau / worksheet data access
│   │   └── settings.ts         # Settings persistence and helpers
│   ├── App.tsx                 # Main app shell
│   ├── App.css                 # App-level styles
│   ├── index.css               # Global styles
│   ├── main.tsx                # React app bootstrap
│   └── types.ts                # Shared TypeScript types
├── config.html                 # Config dialog HTML entry
├── index.html                  # Main extension HTML entry
├── package.json                # Project scripts and dependencies
├── vite.config.ts              # Vite configuration
├── eslint.config.js            # ESLint configuration
├── tsconfig.json               # Base TypeScript config
├── tsconfig.app.json           # App TypeScript config
├── tsconfig.node.json          # Node/Vite TypeScript config
└── README.md                   # Project documentation
```

## License

Add your license here, e.g. MIT.
