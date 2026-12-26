"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { errorMessage } from "./api";

// A mutation that shows a toast on success or failure and refreshes related data.
//   const save = useAction((body) => api.post("/x", body), { success: "Saved", invalidate: [["x"]] })
export function useAction(fn, { success, invalidate = [], onSuccess, onError } = {}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (res, vars) => {
      const msg = typeof success === "function" ? success(res?.data, vars) : success || res?.data?.message;
      if (msg) toast.success(msg);
      invalidate.forEach((key) => qc.invalidateQueries({ queryKey: key }));
      onSuccess?.(res?.data, vars);
    },
    onError: (err) => {
      toast.error(errorMessage(err));
      onError?.(err);
    },
  });
}
