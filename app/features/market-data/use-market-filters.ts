import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import type { LessonTask } from "~/features/learning/lesson-task";
import {
  marketDirectionOptions,
  marketSectorOptions,
  marketSortOptions,
} from "./market-filters";
import type { MarketFilters } from "./market-filters";
import { marketSearch } from "./market-search";

type FormFilters = Pick<
  MarketFilters,
  "query" | "sector" | "sort" | "direction"
>;

function formFiltersOf(filters: MarketFilters): FormFilters {
  return {
    query: filters.query,
    sector: filters.sector,
    sort: filters.sort,
    direction: filters.direction,
  };
}

/**
 * The filters that the page shows: the view of the address, and the fields of the form as the reader changes them, before the form is sent. A change of the sector, the order, or its direction also changes the address in place, so that a reload or a shared address shows the same list. A search changes the address only when the reader sends it, because the address would otherwise change with every letter.
 *
 * Hydration must adopt values entered through the native form before scripts arrived.
 */
export function useMarketFilters(
  filters: MarketFilters,
  task: LessonTask | undefined,
) {
  const [fields, setFields] = useState(() => formFiltersOf(filters));
  const formRef = useRef<HTMLFormElement>(null);
  const navigate = useNavigate();
  useEffect(() => {
    const form = formRef.current;
    if (form === null) return;
    const query = form.querySelector<HTMLInputElement>('input[name="q"]');
    const sector = form.querySelector<HTMLInputElement>(
      'input[name="sector"]:checked',
    );
    const sort = form.querySelector<HTMLSelectElement>('select[name="sort"]');
    const direction = form.querySelector<HTMLInputElement | HTMLSelectElement>(
      '[name="direction"]',
    );
    setFields((current) => ({
      query: query?.value ?? current.query,
      sector:
        marketSectorOptions().find((option) => option.value === sector?.value)
          ?.value ?? current.sector,
      sort:
        marketSortOptions().find((option) => option.value === sort?.value)
          ?.value ?? current.sort,
      direction:
        marketDirectionOptions().find(
          (option) => option.value === direction?.value,
        )?.value ?? current.direction,
    }));
  }, []);
  const live: MarketFilters = { ...filters, ...fields };
  const setLive = (next: MarketFilters): void => {
    setFields(formFiltersOf(next));
    if (
      next.sector !== live.sector ||
      next.sort !== live.sort ||
      next.direction !== live.direction
    ) {
      void navigate(marketSearch(next, task), {
        replace: true,
        preventScrollReset: true,
        defaultShouldRevalidate: false,
      });
    }
  };
  return { live, setLive, formRef };
}
