// US-79: the kids spreadsheet staff shop from. Same columns as the OneLife
// Google Form responses sheet the team used before the app, plus the card
// code (first column) so a row on the sheet matches the card and the gift tag.
//
// Built from the staff DataBundle, so RLS has already decided which households
// this viewer may see: a volunteer without confidential clearance never gets
// confidential rows at all. On top of that, a cleared volunteer gets the same
// first-initial redaction as every other shared staff view, and no guardian
// name or phone for a confidential household, because this file leaves the app.
import {
  displayChildGender,
  displayFirstName,
  getActiveAssignment,
  getChildCardNumber,
  isChildOnHold,
} from "./queries";
import type { AssignmentStatus, DataBundle } from "./types";
import type { XlsxCell, XlsxSheet } from "./xlsx";

const STATUS_LABEL: Record<AssignmentStatus, string> = {
  pledged: "Assigned",
  purchased: "Assigned",
  received_at_church: "Received at church",
  verified: "Verified",
  delivered: "Delivered",
  cancelled: "Needs a sponsor",
};

const COLUMNS: { header: string; width: number }[] = [
  { header: "Code", width: 9 },
  { header: "Child first name", width: 16 },
  { header: "Age", width: 6 },
  { header: "Sex", width: 7 },
  { header: "Grade", width: 7 },
  { header: "Shirt size", width: 11 },
  { header: "Pant size", width: 11 },
  { header: "Shoe size", width: 10 },
  { header: "Interests or hobbies", width: 30 },
  { header: "Needs / essentials", width: 30 },
  { header: "Fun item 1", width: 28 },
  { header: "Fun item 2", width: 28 },
  { header: "Fun item 3", width: 28 },
  { header: "Parent/guardian name", width: 22 },
  { header: "Parent/guardian phone", width: 16 },
  { header: "School", width: 18 },
  { header: "Sponsor", width: 22 },
  { header: "Gift status", width: 18 },
];

export interface KidsSpreadsheetOptions {
  viewerIsAdmin: boolean;
  /** A drive_schools id to limit to one school, or "all". */
  driveSchoolId: string;
}

export function buildKidsSpreadsheet(data: DataBundle, opts: KidsSpreadsheetOptions): XlsxSheet {
  const families = new Map(
    data.families.filter((f) => f.driveId === data.drive.id).map((f) => [f.id, f])
  );
  const schoolNameByDriveSchool = new Map(
    data.driveSchools.map((ds) => [ds.id, data.schools.find((s) => s.id === ds.schoolId)?.name ?? ""])
  );

  const rows = data.children
    .filter((child) => {
      const family = families.get(child.familyId);
      if (!family) return false;
      // Under duplicate review: out of every working list until released.
      if (isChildOnHold(child)) return false;
      return opts.driveSchoolId === "all" || family.driveSchoolId === opts.driveSchoolId;
    })
    .map((child) => {
      const family = families.get(child.familyId)!;
      const redact = family.isConfidential && !opts.viewerIsAdmin;
      const wishlist = data.wishlistItems
        .filter((w) => w.childId === child.id)
        .sort((a, b) => a.position - b.position)
        .map((w) => w.description);
      const card = data.cards.find((c) => c.childId === child.id);
      const assignment = card ? getActiveAssignment(data, card.id) : undefined;
      const sponsor = assignment ? data.sponsors.find((s) => s.id === assignment.sponsorId) : undefined;
      const status = child.isHighSchooler
        ? "Self-shops (high school)"
        : assignment
          ? STATUS_LABEL[assignment.status]
          : "Needs a sponsor";

      const cardNumber = getChildCardNumber(data, child);
      const cells: XlsxCell[] = [
        cardNumber,
        displayFirstName(child.firstName, family.isConfidential, opts.viewerIsAdmin),
        child.age,
        displayChildGender(child.sex),
        child.grade,
        child.shirtSize,
        child.pantSize,
        child.shoeSize,
        child.otherNotes,
        child.specificNeeds,
        wishlist[0],
        wishlist[1],
        // A hand-entered child can have more than three; keep them all.
        wishlist.slice(2).join("; "),
        redact ? "" : family.guardianName,
        redact ? "" : family.guardianPhone,
        family.driveSchoolId ? schoolNameByDriveSchool.get(family.driveSchoolId) : "",
        sponsor?.name,
        status,
      ];
      return { cardNumber, cells };
    })
    .sort((a, b) => a.cardNumber.localeCompare(b.cardNumber, undefined, { numeric: true }))
    .map((r) => r.cells);

  return {
    name: "Kids",
    header: COLUMNS.map((c) => c.header),
    widths: COLUMNS.map((c) => c.width),
    rows,
  };
}
