"use client";

import { useQuery } from "@tanstack/react-query";
import { get } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { SelectField } from "@/components/ui/Field";

// Only the super admin chooses a department; coordinators are locked to their own
export default function DepartmentSelect({ value, onChange, label = "Department", placeholder = "Choose a department" }) {
  const { user } = useAuth();
  const q = useQuery({ queryKey: ["departments"], queryFn: () => get("/departments"), enabled: user.role === "SUPER_ADMIN" });
  if (user.role !== "SUPER_ADMIN") return null;
  return (
    <SelectField label={label} name="department" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{placeholder}</option>
      {(q.data?.departments || []).map((d) => (
        <option key={d.id} value={d.id}>
          {d.name} ({d.code})
        </option>
      ))}
    </SelectField>
  );
}
