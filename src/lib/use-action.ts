"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import type { ActionResult } from "@/server/actions/run";

/** Ejecuta una Server Action con estado pendiente y avisos (toast) de éxito o error. */
export function useAction() {
  const [pending, startTransition] = useTransition();
  function run<T>(
    fn: () => Promise<ActionResult<T>>,
    options: { success?: string; onSuccess?: (data: T) => void } = {},
  ) {
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) return void toast.error(res.error);
      if (options.success) toast.success(options.success);
      options.onSuccess?.(res.data);
    });
  }
  return { pending, run };
}
