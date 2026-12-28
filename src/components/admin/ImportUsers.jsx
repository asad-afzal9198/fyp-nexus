"use client";

// Popup for importing students or supervisors from Excel or CSV

import clsx from "clsx";
import { useState } from "react";
import { motion } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileSpreadsheet, Download, CheckCircle2, AlertCircle, ArrowLeft } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { downloadFile } from "@/lib/download";
import { downloadLinks } from "@/components/admin/PasswordLinks";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import FileDrop from "@/components/ui/FileDrop";

// The two kinds of accounts that can be imported
const ROLES = [
  ["STUDENT", "Students"],
  ["SUPERVISOR", "Supervisors"],
];

// Three steps: choose a file → check the preview → create accounts and send the password links
export default function ImportUsers({ open, onClose }) {
  const qc = useQueryClient();
  const [role, setRole] = useState("STUDENT");
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  // Goes back to an empty popup
  const reset = () => {
    setFile(null);
    setPreview(null);
    setResult(null);
  };
  const close = () => {
    reset();
    onClose();
  };

  // dryRun true only checks the file; false creates the accounts
  const upload = async (dryRun) => {
    const fd = new FormData();
    fd.append("role", role);
    fd.append("dryRun", String(dryRun));
    fd.append("file", file);
    setBusy(true);
    try {
      const { data } = await api.post("/admin/users/import", fd);
      if (dryRun) setPreview(data);
      else {
        setResult(data);
        qc.invalidateQueries({ queryKey: ["admin"] });
        toast.success(`${data.created.length} accounts created`);
      }
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const downloadSheet = () => downloadLinks(result.created, `FYP Portal password links, ${role === "STUDENT" ? "students" : "supervisors"}`);

  const step = result ? 3 : preview ? 2 : 1;

  return (
    <Modal
      open={open}
      onClose={close}
      width={760}
      title="Import users from Excel"
      description={["Fill in the template, then upload it.", "Check the rows before creating accounts.", "Accounts created."][step - 1]}
      footer={
        step === 1 ? (
          <>
            <Button variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button onClick={() => upload(true)} loading={busy} disabled={!file}>
              Check file
            </Button>
          </>
        ) : step === 2 ? (
          <>
            <Button variant="ghost" onClick={() => setPreview(null)} className="mr-auto">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Choose another file
            </Button>
            <Button onClick={() => upload(false)} loading={busy} disabled={!preview.summary.valid}>
              Create {preview.summary.valid} account{preview.summary.valid === 1 ? "" : "s"}
              {preview.summary.invalid > 0 && `, skip ${preview.summary.invalid}`}
            </Button>
          </>
        ) : (
          <Button variant="outline" onClick={close}>
            Done
          </Button>
        )
      }
    >
      {/* Step indicator */}
      <ol className="mb-5 flex items-center gap-2 text-[12.5px]" aria-label="Progress">
        {["Upload", "Check", "Send links"].map((label, i) => (
          <li key={label} className="flex items-center gap-2">
            <span className={clsx("grid h-6 w-6 place-items-center rounded-full font-semibold", i + 1 < step ? "bg-ok text-white" : i + 1 === step ? "bg-forest text-white" : "bg-forest-mist text-ink-3")}>{i + 1}</span>
            <span className={i + 1 === step ? "font-medium text-ink" : "text-ink-3"}>{label}</span>
            {i < 2 && <span className="h-px w-6 bg-line-strong" aria-hidden="true" />}
          </li>
        ))}
      </ol>

      {step === 1 && (
        <div className="space-y-5">
          <div className="segmented" role="tablist" aria-label="Who are you importing?">
            {ROLES.map(([k, label]) => (
              <button key={k} role="tab" aria-selected={role === k} onClick={() => setRole(k)} className={clsx("rounded-[8px] px-3.5 py-1.5", role === k ? "bg-forest text-white" : "text-ink-2 hover:text-ink")}>
                {label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-4 rounded-tile border border-line bg-paper p-4">
            <FileSpreadsheet className="h-9 w-9 shrink-0 text-ok" aria-hidden="true" />
            <div className="flex-1 text-[14px]">
              <p className="font-medium">Start with the template</p>
              <p className="text-ink-2">It has the right columns and a sheet explaining each one.</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => downloadFile(`/admin/users/import-template?role=${role}`, `${role === "STUDENT" ? "students" : "supervisors"}-template.xlsx`).catch((e) => toast.error(errorMessage(e)))}>
              <Download className="h-4 w-4" aria-hidden="true" /> Template
            </Button>
          </div>
          <FileDrop file={file} onFile={setFile} maxMb={2} accept=".xlsx,.csv" hint="Excel (.xlsx) or CSV, up to 500 people" />
        </div>
      )}

      {step === 2 && (
        <>
          <div className="mb-3 flex flex-wrap gap-2">
            <Badge tone="ok">{preview.summary.valid} ready</Badge>
            {preview.summary.invalid > 0 && <Badge tone="risk">{preview.summary.invalid} need fixing</Badge>}
            <span className="text-[13px] text-ink-3">Rows with problems are skipped. Fix them in Excel and import them later.</span>
          </div>
          <div className="scrollbar-thin max-h-[48vh] overflow-auto rounded-tile border border-line">
            <table className="w-full min-w-[620px] text-left text-[13.5px]">
              <thead className="sticky top-0 bg-paper text-[12px] text-ink-3">
                <tr>
                  <th className="px-3 py-2 font-medium">Row</th>
                  <th className="px-3 py-2 font-medium">Name</th>
                  {role === "STUDENT" && <th className="px-3 py-2 font-medium">Roll number</th>}
                  <th className="px-3 py-2 font-medium">Email</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((r) => (
                  <tr key={r.row} className={clsx("border-t border-line/70", r.errors.length && "bg-risk-tint/40")}>
                    <td className="num px-3 py-2 text-ink-3">{r.row}</td>
                    <td className="px-3 py-2">{r.name || <span className="text-ink-3">—</span>}</td>
                    {role === "STUDENT" && <td className="px-3 py-2">{r.rollNumber}</td>}
                    <td className="max-w-[220px] truncate px-3 py-2">{r.email}</td>
                    <td className="px-3 py-2">
                      {r.errors.length ? (
                        <span className="inline-flex items-start gap-1 text-risk">
                          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          {r.errors.join(". ")}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-ok">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Ready
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {step === 3 && (
        <div className="space-y-5">
          <motion.div initial={{ scale: 0.96, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex items-center gap-4 rounded-tile border border-ok/30 bg-ok-tint/60 p-4">
            <CheckCircle2 className="h-9 w-9 shrink-0 text-ok" aria-hidden="true" />
            <div className="flex-1">
              <p className="font-semibold">
                {result.created.length} account{result.created.length === 1 ? "" : "s"} created
              </p>
              <p className="text-[13.5px] text-ink-2">{result.emailing ? "Each person is being emailed a link to choose their password." : "Send each person their own link so they can choose a password."}</p>
            </div>
          </motion.div>
          <Button size="lg" className="w-full" onClick={downloadSheet} disabled={!result.created.length}>
            <Download className="h-5 w-5" aria-hidden="true" /> Download links (Excel)
          </Button>
          <p className="text-[12.5px] text-ink-3">Each link works once and expires in 7 days. Send people only their own link. If one gets lost, make a new one from the Users page.</p>
          {result.failed.length > 0 && (
            <div>
              <p className="mb-1.5 text-[13px] font-medium text-risk">{result.failed.length} rows were not imported</p>
              <ul className="max-h-40 space-y-1 overflow-y-auto text-[13px] text-ink-2">
                {result.failed.map((f) => (
                  <li key={f.row}>
                    Row {f.row}
                    {f.name && ` (${f.name})`}: {f.errors.join(". ")}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
