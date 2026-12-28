import React, { ReactNode, useState, useMemo } from 'react';
import clsx from 'clsx';
import { ChevronUp, ChevronDown, ChevronsUpDown, ChevronLeft, ChevronRight } from 'lucide-react';

export interface Column<T> {
  key: string;
  header: ReactNode;
  render?: (row: T, index: number) => ReactNode;
  sortable?: boolean;
  align?: 'left' | 'center' | 'right';
  className?: string;
  width?: string;
}

export interface DataTableProps<T> {
  columns: Column<T>[];
  data: T[];
  keyExtractor?: (row: T, index: number) => string | number;
  onRowClick?: (row: T, index: number) => void;
  renderExpandedRow?: (row: T, index: number) => ReactNode;
  expandedRowKeys?: Set<string | number>;
  emptyMessage?: string;
  className?: string;
  pageSize?: number;
  loading?: boolean;
}

export function DataTable<T extends Record<string, any>>({
  columns,
  data,
  keyExtractor = (_, index) => index,
  onRowClick,
  renderExpandedRow,
  expandedRowKeys,
  emptyMessage = 'No records available',
  className,
  pageSize = 0,
  loading = false,
}: Readonly<DataTableProps<T>>) {
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);

  const handleSort = (key: string) => {
    setPage(1);
    if (sortKey === key) {
      if (sortDirection === 'asc') {
        setSortDirection('desc');
      } else {
        setSortKey(null);
        setSortDirection('asc');
      }
    } else {
      setSortKey(key);
      setSortDirection('asc');
    }
  };

  const sortedData = useMemo(() => {
    if (!sortKey) return data;
    return [...data].sort((a, b) => {
      const valA = a[sortKey];
      const valB = b[sortKey];
      if (valA === valB) return 0;
      if (valA == null) return 1;
      if (valB == null) return -1;
      if (typeof valA === 'number' && typeof valB === 'number') {
        return sortDirection === 'asc' ? valA - valB : valB - valA;
      }
      return sortDirection === 'asc'
        ? String(valA).localeCompare(String(valB))
        : String(valB).localeCompare(String(valA));
    });
  }, [data, sortKey, sortDirection]);

  const totalPages = pageSize > 0 ? Math.max(1, Math.ceil(sortedData.length / pageSize)) : 1;
  const safePage = Math.min(page, totalPages);
  const displayData = useMemo(() => {
    if (pageSize <= 0) return sortedData;
    const start = (safePage - 1) * pageSize;
    return sortedData.slice(start, start + pageSize);
  }, [sortedData, pageSize, safePage]);

  if (loading) {
    return (
      <div className={clsx('w-full rounded-xl border border-[#E4DCF0] bg-white p-4 space-y-2.5', className)}>
        {[1, 2, 3, 4].map((idx) => (
          <div key={idx} className="h-9 rounded bg-[#F4E8FC]/60 animate-pulse" />
        ))}
      </div>
    );
  }

  return (
    <div className={clsx('w-full rounded-xl border border-[#E4DCF0] bg-white overflow-hidden', className)}>
      <div className="w-full overflow-x-auto">
        <table className="w-full border-collapse text-left text-[13px] sm:text-sm">
          <thead>
            <tr className="border-b border-[#E4DCF0] bg-[#F4E8FC]/65 text-[11px] font-semibold uppercase tracking-wider text-[#302B36]">
              {columns.map((col) => {
                const alignClass =
                  col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left';
                return (
                  <th
                    key={col.key}
                    style={col.width ? { width: col.width } : undefined}
                    className={clsx(
                      'px-4 py-3 select-none whitespace-nowrap',
                      alignClass,
                      col.sortable && 'cursor-pointer hover:bg-[#DCEBFF]',
                      col.className
                    )}
                    onClick={() => col.sortable && handleSort(col.key)}
                  >
                    <div className={clsx('inline-flex items-center gap-1', col.align === 'right' && 'flex-row-reverse')}>
                      <span>{col.header}</span>
                      {col.sortable && (
                        <span className="text-[#52677D]">
                          {sortKey === col.key ? (
                            sortDirection === 'asc' ? (
                              <ChevronUp className="h-3.5 w-3.5 text-[#2563EB]" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5 text-[#2563EB]" />
                            )
                          ) : (
                            <ChevronsUpDown className="h-3 w-3 opacity-60" />
                          )}
                        </span>
                      )}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#D8E5F2]">
            {displayData.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-10 text-center text-xs text-[#52677D]">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              displayData.map((row, idx) => {
                const key = keyExtractor(row, idx);
                const isExpanded = expandedRowKeys?.has(key);
                return (
                  <React.Fragment key={key}>
                    <tr
                      onClick={() => onRowClick && onRowClick(row, idx)}
                      className={clsx(
                        'transition-colors',
                        onRowClick ? 'cursor-pointer hover:bg-[#F3F8FD]' : 'hover:bg-[#F3F8FD]/75',
                        isExpanded && 'bg-[#EAF4FF]/65'
                      )}
                    >
                      {columns.map((col) => {
                        const alignClass =
                          col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left';
                        return (
                          <td key={col.key} className={clsx('px-4 py-3 text-[#102A43]', alignClass, col.className)}>
                            {col.render ? col.render(row, idx) : String(row[col.key] ?? '')}
                          </td>
                        );
                      })}
                    </tr>
                    {isExpanded && renderExpandedRow && (
                      <tr className="bg-[#EAF4FF]/45">
                        <td colSpan={columns.length} className="p-0 border-t border-[#D8E5F2]">
                          {renderExpandedRow(row, idx)}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {pageSize > 0 && sortedData.length > pageSize && (
        <div className="flex items-center justify-between px-4 py-2.5 border-t border-[#D8E5F2] bg-[#F3F8FD] text-xs text-[#52677D]">
          <span className="font-mono tabular-nums">
            Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, sortedData.length)} of {sortedData.length}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Previous page"
              className="p-1 rounded border border-[#D8E5F2] bg-white hover:bg-[#EAF4FF] text-[#102A43] disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="font-mono px-2 text-[#102A43] font-semibold">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Next page"
              className="p-1 rounded border border-[#D8E5F2] bg-white hover:bg-[#EAF4FF] text-[#102A43] disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
