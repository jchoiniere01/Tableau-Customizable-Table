import { useEffect, useRef, useState } from 'react';
import { loadSettings } from './tableau/settings';
import { openConfigDialog } from './tableau/api';
import { fetchSummaryPage } from './tableau/api';
import type { RenderRow, TableColumnConfig, TableSettings } from './types';
import DataTable from './components/DataTable';
//import Pager from './components/Pager';


export default function App() {
  const [settings, setSettings] = useState<TableSettings | null>(null);
  const [rows, setRows] = useState<RenderRow[]>([]);
  const [columns, setColumns] = useState<TableColumnConfig[]>([]);
  const [currentPage, setCurrentPage] = useState(0);
  const [totalRows, setTotalRows] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  //const [appHeight, setAppHeight] = useState(() => window.innerHeight);
  const [debugError, setDebugError] = useState<string | null>(null);
  const [debugStage, setDebugStage] = useState('starting');
  const appRootRef = useRef<HTMLDivElement | null>(null);
  const [appHeight, setAppHeight] = useState<number | null>(null);

  async function refresh(page = 0, incomingSettings?: TableSettings) {
    const active = incomingSettings ?? settings;

    if (!active?.worksheetName) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    setColumns(active.columns);

    try {
      const result = await fetchSummaryPage(active.worksheetName, active.pageSize, page);
      setRows(result.rows);
      setTotalRows(result.totalRows);
      setTotalPages(result.totalPages);
      setCurrentPage(page);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load data');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let mounted = true;

    async function init() {
      try {
        if (mounted) setDebugStage('before initializeAsync');

        await (window as any).tableau.extensions.initializeAsync({
          configure: async () => {
            if (mounted) setDebugStage('inside configure callback');

            const payload = await openConfigDialog();

            if (payload && mounted) {
              setDebugStage('configure callback returned payload');
              const next = loadSettings();
              setSettings(next);
              await refresh(0, next);
            }
          }
        });

        if (mounted) setDebugStage('after initializeAsync');

        const loaded = loadSettings();

        if (mounted) setDebugStage('after loadSettings');

        if (mounted) {
          setSettings(loaded);
          setColumns(loaded.columns);
          setDebugStage('before refresh');
          setDebugStage('after refresh');
        }
      } catch (err: any) {
        if (mounted) {
          const message =
            err instanceof Error ? err.message : 'Initialization failed';

          console.error('App initialization failed:', err);
          setError(message);
          setDebugError(
            JSON.stringify(
              {
                message: err?.message,
                name: err?.name,
                errorCode: err?.errorCode,
                stack: err?.stack
              },
              null,
              2
            )
          );
          setLoading(false);
        }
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
    const el = appRootRef.current;
    if (!el) return;

    const update = () => {
      const next = el.parentElement?.clientHeight ?? 0;
      setAppHeight(next > 0 ? next - 6 : null);
    };

    update();

    const observer = new ResizeObserver(() => update());
    observer.observe(el);
    if (el.parentElement) {
      observer.observe(el.parentElement);
    }

    window.addEventListener('resize', update);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
    };
  }, []);

  useEffect(() => {
    document.documentElement.style.height = '100%';
    document.documentElement.style.overflow = 'hidden';

    document.body.style.height = '100%';
    document.body.style.margin = '0';
    document.body.style.overflow = 'hidden';

    const root = document.getElementById('root');
    if (root) {
      root.style.height = '100%';
      root.style.overflow = 'hidden';
    }
  }, []);
  
  useEffect(() => {
    const updateHeight = () => {
      setAppHeight(window.innerHeight);
    };

    updateHeight();
    window.addEventListener('resize', updateHeight);

    return () => {
      window.removeEventListener('resize', updateHeight);
    };
  }, []);

  if (loading) {
    return (
      <div style={{ padding: 12, fontFamily: 'Arial, sans-serif' }}>
        <div>Loading...</div>
        <div style={{ marginTop: 8, fontSize: 12, color: '#6b7280' }}>
          Stage: {debugStage}
        </div>
      </div>
    );
  }
  if (error) {
    return (
      <div
        style={{
          padding: 16,
          color: '#b91c1c',
          background: '#fef2f2',
          fontFamily: 'Arial, sans-serif',
          fontSize: 13
        }}
      >
        <div style={{ fontWeight: 700, marginBottom: 8 }}>
          Extension failed to initialize
        </div>

        <div style={{ marginBottom: 12 }}>{error}</div>

        {debugError && (
          <pre
            style={{
              margin: 0,
              padding: 12,
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              background: '#ffffff',
              border: '1px solid #fecaca',
              borderRadius: 6,
              color: '#111827',
              maxHeight: 300,
              overflow: 'auto'
            }}
          >
            {debugError}
          </pre>
        )}
      </div>
    );
  }
  if (!settings) return <div style={{ padding: 12 }}>No configuration found.</div>;

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        minWidth: 0,
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        background: '#ffffff'
      }}
    >
      <div
        style={{
          flex: 1,
          minWidth: 0,
          minHeight: 0,
          overflow: 'hidden'
        }}
      >
        <DataTable />
      </div>

      {/* <div
        style={{
          flex: '0 0 auto',
          borderTop: '1px solid #d1d5db',
          background: '#ffffff'
        }}
      >
        <Pager
          currentPage={currentPage}
          totalPages={totalPages}
          totalRows={totalRows}
          pageSize={settings.pageSize}
          onPageChange={(page) => refresh(page)}
        />
      </div> */}
    </div>
  );
}