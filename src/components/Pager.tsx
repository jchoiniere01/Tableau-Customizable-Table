interface Props {
  currentPage: number;
  totalPages: number;
  totalRows: number;
  pageSize: number;
  onPageChange: (page: number) => void;
}

export default function Pager({
  currentPage,
  totalPages,
  totalRows,
  pageSize,
  onPageChange
}: Props) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '6px 8px',
        borderTop: '1px solid #d1d5db',
        background: '#fff'
      }}
    >
      <div>{totalRows.toLocaleString()} rows • page size {pageSize}</div>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <button disabled={currentPage <= 0} onClick={() => onPageChange(currentPage - 1)}>
          Prev
        </button>
        <span>{currentPage + 1} / {Math.max(totalPages, 1)}</span>
        <button
          disabled={currentPage >= totalPages - 1}
          onClick={() => onPageChange(currentPage + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}