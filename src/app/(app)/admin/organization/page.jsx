"use client";

// Institutes and departments (super admin only)

import { useState } from "react";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { Building2, Plus } from "lucide-react";
import { api, get } from "@/lib/api";
import { plural } from "@/lib/format";
import { useAction } from "@/lib/useAction";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import { Input } from "@/components/ui/Field";
import { DashboardSkeleton } from "@/components/ui/Loader";
import { ErrorState } from "@/components/ui/States";

export default function OrganizationPage() {
  const q = useQuery({ queryKey: ["admin", "institutes"], queryFn: () => get("/admin/institutes") });
  const [modal, setModal] = useState(null); // { kind: "institute" } | { kind: "department", institute }

  if (q.isLoading) return <DashboardSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;

  return (
    <>
      <PageHeader
        title="Institutes and departments"
        subtitle="The university's structure. Each department runs its own FYP."
        actions={
          <Button onClick={() => setModal({ kind: "institute" })}>
            <Plus className="h-4 w-4" aria-hidden="true" /> New institute
          </Button>
        }
      />
      <div className="space-y-5">
        {q.data.institutes.map((inst, i) => (
          <motion.div key={inst.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
            <Panel
              title={`${inst.name} (${inst.code})`}
              action={
                <Button size="sm" variant="outline" onClick={() => setModal({ kind: "department", institute: inst })}>
                  <Plus className="h-4 w-4" aria-hidden="true" /> Department
                </Button>
              }
            >
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {inst.departments.map((d) => (
                  <li key={d.id} className="rounded-tile border border-line p-4">
                    <div className="flex items-center gap-2.5">
                      <Building2 className="h-4 w-4 text-forest" aria-hidden="true" />
                      <p className="font-medium">{d.name}</p>
                    </div>
                    <p className="mt-2 text-[13px] text-ink-2">
                      {plural(d._count.users, "person", "people")}, {plural(d._count.groups, "group")}, {plural(d._count.sessions, "session")}
                    </p>
                  </li>
                ))}
                {inst.departments.length === 0 && <li className="text-sm text-ink-3">No departments yet.</li>}
              </ul>
            </Panel>
          </motion.div>
        ))}
      </div>
      <OrgModal modal={modal} onClose={() => setModal(null)} />
    </>
  );
}

// One popup for both: it adds an institute or a department
function OrgModal({ modal, onClose }) {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const isDept = modal?.kind === "department";
  const save = useAction(() => (isDept ? api.post("/admin/departments", { name, code, instituteId: modal.institute.id }) : api.post("/admin/institutes", { name, code })), {
    success: isDept ? "Department created with default FYP settings" : "Institute created",
    invalidate: [["admin"], ["departments"]],
    onSuccess: () => {
      setName("");
      setCode("");
      onClose();
    },
  });
  return (
    <Modal
      open={!!modal}
      onClose={onClose}
      title={isDept ? `New department in ${modal.institute.code}` : "New institute"}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => save.mutate()} loading={save.isPending} disabled={name.trim().length < 2 || code.trim().length < 2}>
            Create
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_140px]">
        <Input label="Name" name="oname" value={name} onChange={(e) => setName(e.target.value)} placeholder={isDept ? "Electrical Engineering" : "Institute of Business Administration"} />
        <Input label="Short code" name="ocode" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder={isDept ? "EE" : "IBA"} maxLength={10} />
      </div>
    </Modal>
  );
}
