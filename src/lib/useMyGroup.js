"use client";

import { useQuery } from "@tanstack/react-query";
import { get } from "./api";

// The student's group in the active session. Returns { group: null } when not in one.
export const myGroupQuery = {
  queryKey: ["student", "group"],
  queryFn: async () => {
    try {
      return await get("/student/group");
    } catch (err) {
      if (err.response?.status === 404) return { group: null, reason: err.response.data?.message };
      throw err;
    }
  },
};

export const useMyGroup = () => useQuery(myGroupQuery);
