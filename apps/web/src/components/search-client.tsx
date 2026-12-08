"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { entityCategoryLabels, entityLabels, getMessages } from "@wathiqa/i18n";
import { compareArchiveNames } from "@wathiqa/search";
import { ENTITY_TYPES, type EntityType, type Locale, type SearchResult } from "@wathiqa/shared-types";
import { apiClient } from "../lib/api";

type SearchFilter = EntityType | "ALL";

const entityIcons: Record<EntityType, string> = {
  INDIVIDUAL: "/images/category-individual.png",
  FAMILY: "/images/category-family.png",
  ORGANISATION: "/images/category-organisation.png",
  MINISTRY: "/images/category-ministry.png"
};

export function SearchClient({
  locale,
  initialQuery,
  initialType,
  initialBrowseAll
}: {
  locale: Locale;
  initialQuery: string;
  initialType: SearchFilter;
  initialBrowseAll: boolean;
}) {
  const router = useRouter();
  const t = getMessages(locale);
  const labels = entityLabels[locale];
  const categoryLabels = entityCategoryLabels[locale];
  const [query, setQuery] = useState(initialQuery);
  const [submittedQuery, setSubmittedQuery] = useState(initialQuery);
  const [type, setType] = useState<SearchFilter>(initialType);
  const [browseAll, setBrowseAll] = useState(initialBrowseAll && !initialQuery.trim());
  const [governorate, setGovernorate] = useState("ALL");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [coverUrls, setCoverUrls] = useState<Record<string, string>>({});
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [highlightedSuggestion, setHighlightedSuggestion] = useState(-1);
  const [isSuggesting, setIsSuggesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const nextQuery = initialQuery.trim();
    const nextBrowseAll = initialBrowseAll && !nextQuery;

    if (
      nextQuery === submittedQuery.trim()
      && initialType === type
      && nextBrowseAll === browseAll
    ) {
      return;
    }

    setQuery(initialQuery);
    setSubmittedQuery(nextQuery);
    setType(initialType);
    setBrowseAll(nextBrowseAll);
    setGovernorate("ALL");
    setResults([]);
    setCoverUrls({});
    setSuggestions([]);
    setSuggestionsOpen(false);
    setHighlightedSuggestion(-1);
    setError(null);
  }, [initialBrowseAll, initialQuery, initialType]);

  useEffect(() => {
    let cancelled = false;
    const normalizedQuery = submittedQuery.trim();
    const shouldLoad = browseAll || normalizedQuery.length > 0;
    const params = new URLSearchParams();

    if (normalizedQuery) {
      params.set("q", normalizedQuery);
    }
    if (type !== "ALL") {
      params.set("type", type);
    }
    if (browseAll) {
      params.set("view", "all");
    }

    const suffix = params.toString() ? `?${params.toString()}` : "";
    router.replace(`/${locale}/search${suffix}`, { scroll: false });

    if (!shouldLoad) {
      setResults([]);
      setCoverUrls({});
      setError(null);
      setIsLoading(false);
      return () => {
        cancelled = true;
      };
    }

    const handle = window.setTimeout(() => {
      setIsLoading(true);
      setError(null);

      void apiClient
        .search(normalizedQuery, type, { locale, ...(browseAll ? { all: true } : { limit: 50 }) })
        .then(async (response) => {
          if (cancelled) {
            return;
          }

          setResults(response.data);

          const coverIds = [...new Set(response.data.flatMap((record) => record.coverMediaId ? [record.coverMediaId] : []))];
          const coverResults = await Promise.allSettled(
            coverIds.map(async (mediaId) => {
              const urlResponse = await apiClient.getMediaUrl(mediaId);
              return [mediaId, urlResponse.data.url] as const;
            })
          );

          if (!cancelled) {
            const entries = coverResults.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
            setCoverUrls(Object.fromEntries(entries));
          }
        })
        .catch(() => {
          if (!cancelled) {
            setResults([]);
            setCoverUrls({});
            setError(t.search.serviceUnavailable);
          }
        })
        .finally(() => {
          if (!cancelled) {
            setIsLoading(false);
          }
        });
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [browseAll, locale, router, submittedQuery, t.search.serviceUnavailable, type]);

  useEffect(() => {
    let cancelled = false;
    const normalizedQuery = query.trim();

    if (normalizedQuery.length < 2 || normalizedQuery === submittedQuery.trim()) {
      setSuggestions([]);
      setSuggestionsOpen(false);
      setHighlightedSuggestion(-1);
      setIsSuggesting(false);
      return () => {
        cancelled = true;
      };
    }

    const handle = window.setTimeout(() => {
      setIsSuggesting(true);

      void apiClient
        .search(normalizedQuery, type, { locale, limit: 6 })
        .then((response) => {
          if (cancelled) {
            return;
          }

          setSuggestions(response.meta.suggestions.slice(0, 6));
          setSuggestionsOpen(response.meta.suggestions.length > 0);
          setHighlightedSuggestion(-1);
        })
        .catch(() => {
          if (!cancelled) {
            setSuggestions([]);
            setSuggestionsOpen(false);
            setHighlightedSuggestion(-1);
          }
        })
        .finally(() => {
          if (!cancelled) {
            setIsSuggesting(false);
          }
        });
    }, 200);

    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [locale, query, submittedQuery, type]);

  const regionOptions = useMemo(() => {
    const regions = new Set<string>();
    for (const record of results) {
      const region = locale === "ar" ? record.regionAr : record.regionEn ?? record.regionAr;
      if (region) {
        regions.add(region);
      }
    }
    return [...regions].sort((a, b) => a.localeCompare(b, locale));
  }, [locale, results]);

  const visibleResults = useMemo(() => {
    const filtered = results.filter((record) => {
      const region = locale === "ar" ? record.regionAr : record.regionEn ?? record.regionAr;

      if (governorate !== "ALL" && region !== governorate) {
        return false;
      }

      return true;
    });

    return browseAll ? filtered.sort((left, right) => compareArchiveNames(left, right, locale)) : filtered;
  }, [browseAll, governorate, locale, results]);

  const searchPlaceholder = locale === "ar"
    ? "البحث بالاسم، الرقم الشخصي، كلمة مفتاحية..."
    : "Search by name, ID, keyword...";
  const hasQuery = submittedQuery.trim().length > 0;
  const hasDraftQuery = query.trim().length > 0 && !hasQuery;
  const hasActiveFilters = governorate !== "ALL";
  const hasRequestedResults = browseAll || hasQuery;
  const allLabel = locale === "ar" ? "الكل" : "All";
  const allTitle = locale === "ar" ? "عرض جميع سجلات هذه الفئة" : "Show every record in this category";
  const allTypesLabel = locale === "ar" ? "كل الفئات" : "All categories";
  const typeLabel = locale === "ar" ? "نوع السجل" : "Record type";
  const submitLabel = locale === "ar" ? "تنفيذ البحث" : "Search archive";
  const searchLabel = locale === "ar" ? "ابحث في الأرشيف" : "Search the archive";
  const browseLabel = locale === "ar" ? "استعراض" : "Browse";
  const resultsTitle = locale === "ar" ? "سجلات الأرشيف" : "Archive records";
  const recordCountLabel = locale === "ar"
    ? `${visibleResults.length} ${visibleResults.length === 1 ? "سجل" : "سجلات"}`
    : `${visibleResults.length} ${visibleResults.length === 1 ? "record" : "records"}`;
  const idleMessage = locale === "ar"
    ? "ابحث بالاسم أو اختر «الكل» لعرض سجلات الفئة مرتبة من ا إلى ي."
    : "Search by name or choose All to browse this category from A to Z.";
  const draftMessage = locale === "ar"
    ? "اختر اسماً من الاقتراحات أو اضغط Enter للبحث."
    : "Choose a suggestion or press Enter to search.";
  const alphabeticalMessage = locale === "ar"
    ? `${visibleResults.length} سجل • ترتيب أبجدي ا–ي`
    : `${visibleResults.length} records • A–Z`;
  const statusMessage = isLoading
    ? t.common.loading
    : error ?? (browseAll ? alphabeticalMessage : hasQuery ? t.search.publishedOnly : hasDraftQuery ? draftMessage : idleMessage);

  function commitSearch(value = query) {
    const nextQuery = value.trim();

    setQuery(nextQuery);
    setSubmittedQuery(nextQuery);
    setBrowseAll(false);
    setGovernorate("ALL");
    setSuggestions([]);
    setSuggestionsOpen(false);
    setHighlightedSuggestion(-1);
  }

  function selectSuggestion(suggestion: string) {
    commitSearch(suggestion);
  }

  return (
    <>
      <div className="listing-filter-bar" role="search">
        <div
          className="listing-field listing-query-shell"
          aria-busy={isSuggesting}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
              setSuggestionsOpen(false);
              setHighlightedSuggestion(-1);
            }
          }}
        >
          <label className="listing-field-label" htmlFor="archive-search">{searchLabel}</label>
          <div className="listing-query-control">
            <input
              id="archive-search"
              className="listing-filter-control listing-query-input"
              value={query}
              onChange={(event) => {
                const nextQuery = event.target.value;
                setQuery(nextQuery);
                setSubmittedQuery("");
                setBrowseAll(false);
                setGovernorate("ALL");
                setSuggestionsOpen(nextQuery.trim().length >= 2);
                setHighlightedSuggestion(-1);
              }}
              onFocus={() => {
                if (query.trim().length >= 2 && suggestions.length > 0) {
                  setSuggestionsOpen(true);
                }
              }}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown" && suggestions.length > 0) {
                  event.preventDefault();
                  setSuggestionsOpen(true);
                  setHighlightedSuggestion((current) => (current + 1) % suggestions.length);
                } else if (event.key === "ArrowUp" && suggestions.length > 0) {
                  event.preventDefault();
                  setSuggestionsOpen(true);
                  setHighlightedSuggestion((current) => (current <= 0 ? suggestions.length - 1 : current - 1));
                } else if (event.key === "Enter") {
                  event.preventDefault();
                  const selected = highlightedSuggestion >= 0 ? suggestions[highlightedSuggestion] : undefined;
                  commitSearch(selected ?? query);
                } else if (event.key === "Escape") {
                  setSuggestionsOpen(false);
                  setHighlightedSuggestion(-1);
                }
              }}
              placeholder={searchPlaceholder}
              role="combobox"
              aria-autocomplete="list"
              aria-controls="archive-search-suggestions"
              aria-expanded={suggestionsOpen && suggestions.length > 0}
              aria-activedescendant={highlightedSuggestion >= 0 ? `archive-suggestion-${highlightedSuggestion}` : undefined}
              autoComplete="off"
              autoFocus
            />

            <button className="listing-submit-button" type="button" onClick={() => commitSearch()} aria-label={submitLabel} title={submitLabel}>
              <span className="listing-search-icon" aria-hidden="true" />
            </button>
          </div>

          {suggestionsOpen && suggestions.length > 0 ? (
            <div className="listing-suggestions" id="archive-search-suggestions" role="listbox" aria-label={t.search.suggestionsLabel}>
              {suggestions.map((suggestion, index) => (
                <button
                  className={`listing-suggestion${highlightedSuggestion === index ? " active" : ""}`}
                  id={`archive-suggestion-${index}`}
                  key={suggestion}
                  type="button"
                  role="option"
                  aria-selected={highlightedSuggestion === index}
                  onMouseEnter={() => setHighlightedSuggestion(index)}
                  onClick={() => selectSuggestion(suggestion)}
                >
                  {suggestion}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="listing-field listing-all-field">
          <span className="listing-field-label">{browseLabel}</span>
          <button
            className={`listing-filter-control listing-all-button${browseAll ? " active" : ""}`}
            type="button"
            onClick={() => {
              setQuery("");
              setSubmittedQuery("");
              setGovernorate("ALL");
              setSuggestions([]);
              setSuggestionsOpen(false);
              setHighlightedSuggestion(-1);
              setBrowseAll(true);
            }}
            aria-pressed={browseAll}
            title={allTitle}
          >
            <strong>{allLabel}</strong>
          </button>
        </div>

        <label className="listing-field">
          <span className="listing-field-label">{typeLabel}</span>
          <select
            className="listing-filter-control listing-type-filter"
            value={type}
            onChange={(event) => {
              setType(event.target.value as SearchFilter);
              setQuery("");
              setSubmittedQuery("");
              setBrowseAll(false);
              setGovernorate("ALL");
              setResults([]);
              setCoverUrls({});
              setSuggestions([]);
              setSuggestionsOpen(false);
              setHighlightedSuggestion(-1);
            }}
          >
            <option value="ALL">{allTypesLabel}</option>
            {ENTITY_TYPES.map((entityType) => (
              <option value={entityType} key={entityType}>
                {categoryLabels[entityType]}
              </option>
            ))}
          </select>
        </label>

        <label className="listing-field">
          <span className="listing-field-label">{locale === "ar" ? "المحافظة" : "Governorate"}</span>
          <select
            className="listing-filter-control listing-governorate-filter"
            value={governorate}
            onChange={(event) => setGovernorate(event.target.value)}
          >
            <option value="ALL">{locale === "ar" ? "كل المحافظات" : "All governorates"}</option>
            {regionOptions.map((region) => (
              <option value={region} key={region}>
                {region}
              </option>
            ))}
          </select>
        </label>

      </div>

      <div className="search-state" aria-live="polite" aria-busy={isLoading}>
        {statusMessage}
      </div>

      {visibleResults.length > 0 ? (
        <section className="archive-results" aria-labelledby="archive-results-title">
          <header className="archive-results-header">
            <h2 id="archive-results-title">{resultsTitle}</h2>
            <span>{recordCountLabel}</span>
          </header>
          <div className={`archive-card-grid${visibleResults.every((record) => record.entityType === "ORGANISATION") ? " archive-card-grid--logos" : ""}`}>
            {visibleResults.map((record) => {
              const name = locale === "ar" ? record.displayNameAr : record.displayNameEn ?? record.displayNameAr;
              const region = locale === "ar" ? record.regionAr : record.regionEn ?? record.regionAr;
              const mediaSummary = mediaAvailabilityLabel(record.media, locale);

              return (
                <Link
                  className={`archive-list-card${
                    record.entityType === "ORGANISATION" ? " archive-list-card--organisation" : ""
                  }`}
                  key={record.recordId}
                  href={`/${locale}/record/${record.recordId}`}
                >
                  <span
                    className={`archive-logo-area${
                      record.entityType === "ORGANISATION" ? " archive-logo-area--organisation" : ""
                    }`}
                  >
                    {record.coverMediaId && coverUrls[record.coverMediaId] ? (
                      <img
                        className={`archive-cover-image${
                          record.entityType === "ORGANISATION" ? " archive-cover-image--organisation" : ""
                        }`}
                        src={coverUrls[record.coverMediaId]}
                        alt=""
                      />
                    ) : (
                      <img className="archive-category-placeholder" src={entityIcons[record.entityType]} alt="" aria-hidden="true" />
                    )}
                  </span>
                  <span className="archive-card-meta">
                    <span className="archive-meta-kicker">{labels[record.entityType]}</span>
                    <strong>{name}</strong>
                    <span className="archive-meta-detail">{[region, mediaSummary].filter(Boolean).join(" • ")}</span>
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      ) : hasRequestedResults && !isLoading && !error ? (
        <div className="empty-state">
          <strong>{hasQuery || hasActiveFilters ? t.common.noResults : t.search.placeholder}</strong>
          <p>{hasQuery ? t.common.refineSearch : t.search.publishedOnly}</p>
        </div>
      ) : null}
    </>
  );
}

function mediaAvailabilityLabel(media: SearchResult["media"], locale: Locale) {
  const count = [media.document, media.photo, media.video].filter(Boolean).length;

  if (locale === "ar") {
    return count === 0
      ? "لا توجد مواد منشورة"
      : count === 1
        ? "نوع واحد من المواد"
        : count === 2
          ? "نوعان من المواد"
          : `${count} أنواع من المواد`;
  }

  return count === 0 ? "No published media" : count === 1 ? "1 media type" : `${count} media types`;
}
