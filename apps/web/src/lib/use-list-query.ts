import type { Page } from '@ams/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useDeferredValue, useState } from 'react';
import { api } from './api-client';

/** Search text, page number and data of one list from the API. */
export function useListQuery<Row, Result extends Page<Row> = Page<Row>>(
  path: string,
  filters: Record<string, string> = {},
  pageSize = 20,
) {
  const [search, setSearchText] = useState('');
  const [page, setPage] = useState(1);
  const deferredSearch = useDeferredValue(search);

  const params = new URLSearchParams({
    ...Object.fromEntries(Object.entries(filters).filter(([, value]) => value)),
    search: deferredSearch,
    page: String(page),
    pageSize: String(pageSize),
  }).toString();
  const { data, error } = useQuery({
    queryKey: [path, params],
    queryFn: () => api<Result>(`${path}?${params}`),
    placeholderData: keepPreviousData,
  });

  return {
    /** The whole answer, for lists that carry more than rows. */
    data,
    rows: data?.items,
    error,
    search,
    /** A new search starts at the first page. */
    setSearch: (value: string) => {
      setSearchText(value);
      setPage(1);
    },
    resetPage: () => setPage(1),
    pagination: { page, pageSize, total: data?.total ?? 0, onChange: setPage },
  };
}
