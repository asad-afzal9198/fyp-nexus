"use client";

// Popup for importing past projects from Excel or CSV

import clsx from "clsx";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileSpreadsheet, Download, CheckCircle2, AlertCircle, ArrowLeft } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { downloadFile } from "@/lib/download";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import FileDrop from "@/components/ui/FileDrop";

// Upload past projects from Excel: choose file → check rows → import
export default function ImportArchive({ open, onClose }) {
  const qc = useQueryClient();
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const close = () => {
    setFile(null);
    setPreview(null);
    onClose();
  };

  // dryRun true only checks the file; false saves it
  async function upload(dryRun) {
    const fd = new FormData();
    fd.append("dryRun", String(dryRun));
    fd.append("file", file);
    setBusy(true);
    try {
      const { data } = await api.post("/admin/archive/import", fd);
      if (dryRun) setPreview(data);
      else {
        toast.success(`${data.created} past projects added. The originality checker can use them in a minute or two.`);
        qc.invalidateQueries({ queryKey: ["admin", "archive"] });
        close();
      }
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={close}
      width={740}
      title="Import past projects"
      description={preview ? "Check the rows before importing." : "Add past final year projects so the originality checker can compare new proposals with them."}
      footer={
        preview ? (
          <>
            <Button variant="ghost" className="mr-auto" onClick={() => setPreview(null)}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Choose another file
            </Button>
            <Button onClick={() => upload(false)} loading={busy} disabled={!preview.summary.valid}>
              Import {preview.summary.valid} project{preview.summary.valid === 1 ? "" : "s"}
              {preview.summary.invalid > 0 && `, skip ${preview.summary.invalid}`}
            </Button>
          </>
        ) : (
          <>
            <Button variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button onClick={() => upload(true)} loading={busy} disabled={!file}>
              Check file
            </Button>
          </>
        )
      }
    >
      {!preview ? (
        <div className="space-y-5">
          <div className="flex items-center gap-4 rounded-tile border border-line bg-paper p-4">
            <FileSpreadsheet className="h-9 w-9 shrink-0 text-ok" aria-hidden="true" />
            <div className="flex-1 text-[14px]">
              <p className="font-medium">Start with the template</p>
              <p className="text-ink-2">Title, abstract and year are required. Features and future work make the checker much better.</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => downloadFile("/admin/archive/import-template", "past-projects-template.xlsx").catch((e) => toast.error(errorMessage(e)))}>
              <Download className="h-4 w-4" aria-hidden="true" /> Template
            </Button>
          </div>
          <FileDrop file={file} onFile={setFile} maxMb={2} accept=".xlsx,.csv" hint="Excel (.xlsx) or CSV, up to 1,000 projects" />
        </div>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap gap-2">
            <Badge tone="ok">{preview.summary.valid} ready</Badge>
            {preview.summary.invalid > 0 && <Badge tone="risk">{preview.summary.invalid} need fixing</Badge>}
          </div>
          <div className="scrollbar-thin max-h-[48vh] overflow-auto rounded-tile border border-line">
            <table className="w-full min-w-[560px] text-left text-[13.5px]">
              <thead className="sticky top-0 bg-paper text-[12px] text-ink-3">
                <tr>
                  <th className="px-3 py-2 font-medium">Row</th>
                  <th className="px-3 py-2 font-medium">Project</th>
                  <th className="px-3 py-2 font-medium">Year</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((r) => (
                  <tr key={r.row} className={clsx("border-t border-line/70", r.errors.length && "bg-risk-tint/40")}>
                    <td className="num px-3 py-2 text-ink-3">{r.row}</td>
                    <td className="max-w-[280px] truncate px-3 py-2">{r.title || "—"}</td>
                    <td className="num px-3 py-2">{r.year || "—"}</td>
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
    </Modal>
  );
}
