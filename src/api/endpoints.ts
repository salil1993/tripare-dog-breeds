export const endpoints = {
  groups: '/groups',
  breedById: (id: string) => `/breeds/${encodeURIComponent(id)}` as const,
  breedsPage: (page: number, pageSize: number) => {
    const query = new URLSearchParams({
      'page[number]': String(page),
      'page[size]': String(pageSize),
    });
    return `/breeds?${query.toString()}` as const;
  },
} as const;
