export function submitGlobalProductSearch(
  query: string,
  categoryId: string,
  navigate: (path: string) => void,
): boolean {
  const trimmedQuery = query.trim();
  if (!trimmedQuery) return false;

  const params = new URLSearchParams({ page: '0', q: trimmedQuery });
  if (categoryId) params.set('categoryId', categoryId);
  navigate(`/search?${params.toString()}`);
  return true;
}

export function submitGlobalProductSearchOnKey(key: string, submit: () => void): boolean {
  if (key !== 'Enter') return false;
  submit();
  return true;
}
