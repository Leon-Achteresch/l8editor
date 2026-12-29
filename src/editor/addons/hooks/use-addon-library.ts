import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { addonsQueryOptions } from "../lib/addon-catalog";
import { searchAddons } from "../lib/addon-search";

export function useAddonLibrary(active: boolean) {
  const query = useQuery({ ...addonsQueryOptions, enabled: active });
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const addons = query.data;
  const categories = useMemo(() => [...new Set(addons?.map((addon) => addon.category))], [addons]);
  const visible = useMemo(() => searchAddons(addons ?? [], search, category), [addons, search, category]);
  const reset = () => { setSearch(""); setCategory(""); };
  return { query, search, setSearch, category, setCategory, categories, visible, reset };
}
