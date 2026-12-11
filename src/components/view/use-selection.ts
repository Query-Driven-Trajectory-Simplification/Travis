import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";
import { setViewParams, type View } from "@/lib/dataset";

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

export function useSetView() {
  const updateParams = useUpdateParams();
  return useCallback(
    (view: View, sel?: number | null) =>
      updateParams(
        (params) => {
          setViewParams(params, view);
          if (sel === null) params.delete("sel");
          else if (sel !== undefined) params.set("sel", String(sel));
        },
        { replace: true },
      ),
    [updateParams],
  );
}
