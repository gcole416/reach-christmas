"use client";

import { useState } from "react";
import { useData } from "@/lib/store";
import { displayChildGender, displayFirstName, getSchoolsForDrive, getShoppingList } from "@/lib/queries";
import { buildKidsSpreadsheet } from "@/lib/kidsSpreadsheet";
import { downloadXlsx } from "@/lib/xlsx";
import { StatusBadge } from "@/components/StatusBadge";
import { AdminPageHeader } from "../AdminPageHeader";

// What the admin team still needs to shop for: every card that's reached
// church with a volunteer note attached and hasn't advanced to 'verified'
// yet. Marking a row verified here advances that assignment's status the
// same way the fulfillment board's "Mark verified" button does, so it drops
// off both places at once.
export default function ShoppingListPage() {
  const { data, viewerRole, updateAssignmentStatus } = useData();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rowError, setRowError] = useState<{ id: string; message: string } | null>(null);
  const [schoolFilter, setSchoolFilter] = useState("all");

  if (!data) return null;

  const isAdmin = viewerRole === "admin";
  const schools = getSchoolsForDrive(data);
  const allRows = getShoppingList(data).map((row) => {
    // Confidential children never reach this list (claim_card refuses
    // confidential cards), but mirror displayFirstName's gate anyway so the
    // age/gender/sizes line can't outrun the name redaction if that ever changes.
    const showDetails = !row.isConfidential || isAdmin;
    const specs = (
      showDetails
        ? [
            row.age !== null ? `Age ${row.age}` : null,
            displayChildGender(row.sex),
            row.shirtSize ? `Shirt ${row.shirtSize}` : null,
            row.pantSize ? `Pants ${row.pantSize}` : null,
            row.shoeSize ? `Shoes ${row.shoeSize}` : null,
          ]
        : []
    ).filter(Boolean) as string[];
    return {
      ...row,
      displayName: displayFirstName(row.childFirstName, row.isConfidential, isAdmin),
      specs,
    };
  });

  const rows = allRows.filter(
    (row) => schoolFilter === "all" || row.driveSchoolId === schoolFilter
  );

  // US-79: every child in the drive (or the picked school) as an .xlsx, with
  // the card code, so the team can shop from a spreadsheet.
  function handleDownloadSpreadsheet() {
    if (!data) return;
    const sheet = buildKidsSpreadsheet(data, { viewerIsAdmin: isAdmin, driveSchoolId: schoolFilter });
    const code = schools.find((s) => s.driveSchoolId === schoolFilter)?.code ?? "all";
    const today = new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD, local time
    downloadXlsx(`reach-kids-${code}-${today}.xlsx`, sheet);
  }

  async function handleMarkVerified(assignmentId: string) {
    setBusyId(assignmentId);
    setRowError(null);
    const result = await updateAssignmentStatus(assignmentId, "verified");
    setBusyId(null);
    if (!result.ok) setRowError({ id: assignmentId, message: result.error });
  }

  return (
    <div className="mx-auto max-w-7xl px-6 py-10">
      <div className="print:hidden">
        <AdminPageHeader
          title="Shopping list"
          description="Every open volunteer note: what to check against the wishlist and pick up at the store. Mark a row verified once it's been checked or topped up, and it drops off this list."
        />

        <div className="mb-6 flex flex-wrap items-center gap-3">
          <select
            value={schoolFilter}
            onChange={(e) => setSchoolFilter(e.target.value)}
            className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink-primary"
          >
            <option value="all">All schools</option>
            {schools.map((s) => (
              <option key={s.driveSchoolId} value={s.driveSchoolId}>
                {s.name}
              </option>
            ))}
          </select>
          <p className="text-sm text-ink-muted">
            {rows.length} of {allRows.length} open note{allRows.length === 1 ? "" : "s"}
          </p>
          <div className="ml-auto flex flex-wrap gap-2">
            <button
              onClick={handleDownloadSpreadsheet}
              title="Every child with their card code, sizes, needs and wishlist, as an Excel file"
              className="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-ink-primary hover:border-cat-blue"
            >
              Download kids spreadsheet
            </button>
            {rows.length > 0 ? (
              <button
                onClick={() => window.print()}
                className="rounded-lg bg-cat-blue px-4 py-2 text-sm font-medium text-white hover:opacity-90"
              >
                Print this page
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-10 text-center text-ink-secondary print:hidden">
          {allRows.length === 0 ? "Nothing to shop for right now." : "No open notes match this filter."}
        </div>
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => {
            const busy = busyId === row.assignmentId;
            return (
              <li
                key={row.assignmentId}
                className="rounded-xl border border-border bg-surface p-4 text-sm print:border-2 print:border-black print:rounded-none print:break-inside-avoid"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-ink-primary print:text-black">
                    {row.displayName} <span className="font-normal text-ink-muted print:text-black">({row.cardNumber})</span>
                  </span>
                  <StatusBadge status={row.status} />
                </div>
                {row.specs.length > 0 ? (
                  <p className="mt-1 text-xs text-ink-secondary print:text-black">
                    {row.specs.join(" · ")}
                  </p>
                ) : null}
                <p className="mt-2 text-ink-secondary print:text-black">{row.notes}</p>
                <p className="mt-2 text-xs text-ink-muted print:text-black">
                  Claimed {row.daysSinceClaimed}d ago
                </p>
                {rowError?.id === row.assignmentId ? (
                  <p className="mt-2 text-xs text-status-critical">{rowError.message}</p>
                ) : null}
                <button
                  onClick={() => handleMarkVerified(row.assignmentId)}
                  disabled={busy}
                  className="mt-3 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-ink-secondary hover:border-cat-blue hover:text-ink-primary disabled:opacity-50 print:hidden"
                >
                  {busy ? "Saving…" : "Mark verified"}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
