import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";
import { setViewParams, type MlsimpView } from "@/lib/mlsimp";

// Selection (?sel=…) and view (?v=…&cr=…) live in the URL, so the table, the slider
// and the map share them, and the server renders the table for the chosen file
function useUpdateParams() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  return useCallback(
    (update: (params: URLSearchParams) => void, { replace = false } = {}) => {
      const params = new URLSearchParams(searchParams.toString());
      update(params);
      const query = params.toString();
      const href = query ? `${pathname}?${query}` : pathname;
      if (replace) router.replace(href, { scroll: false });
      else router.push(href, { scroll: false });
    },
    [router, pathname, searchParams],
  );
}

export function useSelection() {
  const updateParams = useUpdateParams();
  return useCallback(
    (id: number | null) =>
      updateParams((params) => {
        if (id === null) params.delete("sel");
        else params.set("sel", String(id));
      }),
    [updateParams],
  );
}

// Replaces rather than pushes, so dragging the slider doesn't fill the history
export function useSetView() {
  const updateParams = useUpdateParams();
  return useCallback(
    (view: MlsimpView) =>
      updateParams((params) => setViewParams(params, view), { replace: true }),
    [updateParams],
  );
}
