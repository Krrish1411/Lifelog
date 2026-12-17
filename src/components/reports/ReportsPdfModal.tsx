import { Check, Printer, Search } from "lucide-react";
import { fmtDur } from "../../utils/core";
import { ActionButton } from "../../ui/primitives";
import { Modal, cn } from "../ui";

export type PrintScope = "summary" | "top5" | "custom" | "all";

export interface CalibrationRow {
  key: string;
  name: string;
  planned: number;
  actual: number;
}

export function ReportsPdfModal({
  open,
  onClose,
  pdfScope,
  setPdfScope,
  calibration,
  selectedTaskKeys,
  setSelectedTaskKeys,
  taskSearchQuery,
  setTaskSearchQuery,
  onPrint,
}: {
  open: boolean;
  onClose: () => void;
  pdfScope: PrintScope;
  setPdfScope: (scope: PrintScope) => void;
  calibration: CalibrationRow[];
  selectedTaskKeys: Set<string>;
  setSelectedTaskKeys: (keys: Set<string>) => void;
  taskSearchQuery: string;
  setTaskSearchQuery: (q: string) => void;
  onPrint: () => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title="Export PDF / Print Report" width={560}>
      <div className="flex flex-col gap-4 text-xs">
        <p className="text-[12.5px] text-[var(--mut)] leading-relaxed">
          Choose what to include in your PDF report.
        </p>

        <div className="flex flex-col gap-2">
          {[
            {
              id: "top5" as const,
              title: "Summary + Top 5 Tasks (Recommended)",
              desc: "Overview KPIs, rhythm charts, streaks, top tags, and top 5 estimate calibrations.",
            },
            {
              id: "all" as const,
              title: `Full Detailed (${calibration.length} items)`,
              desc: "Includes all estimated items in this date range.",
            },
            {
              id: "custom" as const,
              title: "Custom Task Selection",
              desc: "Choose specific tasks or projects to include.",
            },
            {
              id: "summary" as const,
              title: "Overview Only",
              desc: "Summary totals, category breakdowns, and tags.",
            },
          ].map((opt) => {
            const selected = pdfScope === opt.id;
            return (
              <button
                type="button"
                key={opt.id}
                onClick={() => setPdfScope(opt.id)}
                className={cn(
                  "w-full text-left cursor-pointer rounded-[10px] border p-3 transition-colors",
                  selected
                    ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                    : "border-[var(--line)] bg-[var(--bg)] hover:bg-[var(--panel2)]"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      "font-semibold text-[13px]",
                      selected ? "text-[var(--accent)]" : "text-[var(--text)]"
                    )}
                  >
                    {opt.title}
                  </span>
                  <span
                    className={cn(
                      "h-4 w-4 rounded-[6px] border flex items-center justify-center shrink-0",
                      selected
                        ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                        : "border-[var(--line)]"
                    )}
                  >
                    {selected && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                  </span>
                </div>
                <p className="mt-1 text-[11.5px] text-[var(--mut)]">{opt.desc}</p>
              </button>
            );
          })}
        </div>

        {pdfScope === "custom" && (
          <div className="flex flex-col gap-2 rounded-[10px] border border-[var(--line)] bg-[var(--bg)] p-3">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--mut)]" />
                <input
                  type="text"
                  value={taskSearchQuery}
                  onChange={(e) => setTaskSearchQuery(e.target.value)}
                  placeholder="Search tasks..."
                  className="w-full rounded-[8px] border border-[var(--line)] bg-[var(--panel)] py-1.5 pl-8 pr-3 text-xs outline-none focus:border-[var(--accent)]"
                />
              </div>
              <ActionButton
                size="sm"
                variant="secondary"
                onClick={() => setSelectedTaskKeys(new Set(calibration.map((c) => c.key)))}
              >
                All
              </ActionButton>
              <ActionButton
                size="sm"
                variant="secondary"
                onClick={() => setSelectedTaskKeys(new Set())}
              >
                Clear
              </ActionButton>
            </div>
            <div className="max-h-48 overflow-y-auto space-y-1 pr-1">
              {calibration
                .filter(
                  (c) =>
                    !taskSearchQuery ||
                    c.name.toLowerCase().includes(taskSearchQuery.toLowerCase())
                )
                .map((c) => {
                  const isChecked = selectedTaskKeys.has(c.key);
                  return (
                    <label
                      key={c.key}
                      className="flex cursor-pointer items-center justify-between rounded-[6px] px-2 py-1.5 hover:bg-[var(--panel2)]"
                    >
                      <div className="flex items-center gap-2 min-w-0 pr-2">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {
                            const next = new Set(selectedTaskKeys);
                            if (isChecked) next.delete(c.key);
                            else next.add(c.key);
                            setSelectedTaskKeys(next);
                          }}
                          className="rounded accent-[var(--accent)]"
                        />
                        <span className="truncate text-xs text-[var(--text)]">{c.name}</span>
                      </div>
                      <span className="shrink-0 text-[11px] font-mono tabular-nums text-[var(--mut)]">
                        {fmtDur(c.actual)} / {fmtDur(c.planned)}
                      </span>
                    </label>
                  );
                })}
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--line)]">
          <ActionButton variant="ghost" onClick={onClose}>
            Cancel
          </ActionButton>
          <ActionButton variant="primary" onClick={onPrint}>
            <Printer size={14} strokeWidth={1.75} />
            Generate PDF
          </ActionButton>
        </div>
      </div>
    </Modal>
  );
}
