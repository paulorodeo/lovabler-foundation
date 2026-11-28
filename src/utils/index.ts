/**
 * Utilitários genéricos — não contêm regras de negócio.
 */

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

export function formatDate(iso: string, locale = "pt-BR"): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      day: "2-digit",
      month: "long",
      year: "numeric",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function paginateArray<T>(
  items: readonly T[],
  page = 1,
  limit = 12,
): { data: T[]; pagination: import("@/types").Pagination } {
  const safeLimit = Number.isFinite(limit) && limit >= 1 ? Math.floor(limit) : 12;
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  const isValidPage = Number.isInteger(page) && page >= 1 && page <= totalPages;

  if (!isValidPage) {
    return {
      data: [],
      pagination: {
        page: Number.isFinite(page) ? Math.trunc(page) : 0,
        limit: safeLimit,
        total,
        totalPages,
        hasNext: false,
        hasPrevious: false,
      },
    };
  }

  const start = (page - 1) * safeLimit;
  const data = items.slice(start, start + safeLimit);
  return {
    data,
    pagination: {
      page,
      limit: safeLimit,
      total,
      totalPages,
      hasNext: page < totalPages,
      hasPrevious: page > 1,
    },
  };
}
