"use client";

// FYP handbook: the coordinator uploads the documents used by the assistant

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BookOpen, Upload, Trash2, Bot } from "lucide-react";
import { api, get, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fmtDate } from "@/lib/format";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import Modal from "@/components/ui/Modal";
import FileDrop from "@/components/ui/FileDrop";
import { Input } from "@/components/ui/Field";
import DepartmentSelect from "@/components/admin/DepartmentSelect";
import { Table, Td, Tr } from "@/components/admin/Table";
import { Skeleton } from "@/components/ui/Loader";
import { EmptyState, ErrorState } from "@/components/ui/States";

// Documents the FYP assistant answers from (handbook, rules, templates guide)
export default function KnowledgePage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const q = useQuery({ queryKey: ["admin", "knowledge"], queryFn: () => get("/admin/knowledge") });

  async function remove(d) {
    if (!window.confirm(`Remove “${d.document}”? The assistant will stop using it.`)) return;
    try {
      await api.post("/admin/knowledge/delete", { document: d.document, departmentId: d.departmentId });
      toast.success("Document removed");
      qc.invalidateQueries({ queryKey: ["admin", "knowledge"] });
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  return (
    <>
      <PageHeader
        title="FYP handbook"
        subtitle="Upload the documents the FYP assistant answers from: the handbook, evaluation rules, formatting guides."
        actions={
          <>
            <Button variant="outline" href="/assistant">
              <Bot className="h-4 w-4" aria-hidden="true" /> Try the assistant
            </Button>
            <Button onClick={() => setOpen(true)}>
              <Upload className="h-4 w-4" aria-hidden="true" /> Upload document
            </Button>
          </>
        }
      />

      {q.isLoading ? (
        <Skeleton className="h-60" />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={q.refetch} />
      ) : q.data.documents.length === 0 ? (
        <Panel>
          <EmptyState
            icon={BookOpen}
            title="No documents yet"
            text="Upload your FYP handbook as a PDF. Students and supervisors can then ask the assistant about rules and deadlines and see the section each answer came from."
            action={<Button onClick={() => setOpen(true)}>Upload the handbook</Button>}
          />
        </Panel>
      ) : (
        <Panel bodyClassName="p-0 pb-2">
          <Table head={["Document", "Applies to", "Sections", "Uploaded", ""]} minWidth={640}>
            {q.data.documents.map((d) => (
              <Tr key={`${d.departmentId}-${d.document}`}>
                <Td first>
                  <p className="font-medium">{d.document || "Untitled"}</p>
                  {d.fileName && <p className="text-[12.5px] text-ink-3">{d.fileName}</p>}
                </Td>
                <Td>{d.department ? <Badge tone="forest">{d.department.code}</Badge> : <Badge tone="marigold">Whole university</Badge>}</Td>
                <Td className="num">{d.chunks}</Td>
                <Td>{fmtDate(d.uploadedAt)}</Td>
                <Td last className="text-right">
                  {d.canDelete && (
                    <Button variant="ghost" size="sm" onClick={() => remove(d)} aria-label={`Remove ${d.document}`}>
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  )}
                </Td>
              </Tr>
            ))}
          </Table>
        </Panel>
      )}

      <p className="mt-4 text-[13px] text-ink-3">
        Uploading a document with the same title replaces the old version. Scanned PDFs (photos of pages) can't be read; use a text-based PDF.
        {user.role === "SUPER_ADMIN" && " Leave the department empty to make a document apply to every department."}
      </p>

      <UploadModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}

// Popup for uploading a document
function UploadModal({ open, onClose }) {
  const qc = useQueryClient();
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [busy, setBusy] = useState(false);
  const close = () => {
    setFile(null);
    setTitle("");
    setDepartmentId("");
    onClose();
  };

  async function upload() {
    const fd = new FormData();
    fd.append("title", title.trim() || file.name.replace(/\.[^.]+$/, ""));
    if (departmentId) fd.append("departmentId", departmentId);
    fd.append("file", file);
    setBusy(true);
    try {
      const { data } = await api.post("/admin/knowledge", fd);
      toast.success(`“${data.document}” added: ${data.chunks} sections from ${data.pages} page${data.pages === 1 ? "" : "s"}.`);
      qc.invalidateQueries({ queryKey: ["admin", "knowledge"] });
      close();
    } catch (err) {
      toast.error(err.response?.status === 503 ? "The AI service isn't running, so the document can't be processed right now." : errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={close}
      title="Upload a document"
      description="The assistant reads it, splits it into sections, and cites those sections in its answers."
      footer={
        <>
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button onClick={upload} loading={busy} disabled={!file}>
            Upload
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Input label="Title" name="title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={150} placeholder="e.g. FYP Handbook 2026" hint="Shown as the source of answers." />
        <DepartmentSelect value={departmentId} onChange={setDepartmentId} placeholder="Whole university" />
        <FileDrop file={file} onFile={setFile} maxMb={15} accept=".pdf,.txt,.md" hint="PDF, TXT or Markdown, up to 15 MB" />
        {busy && <p className="text-[13px] text-ink-3">Reading the document. A long handbook can take a minute.</p>}
      </div>
    </Modal>
  );
}
