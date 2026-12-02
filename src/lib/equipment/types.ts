export const EQUIPMENT_TYPES = [
  { value: "tool", label: "Tool" },
  { value: "vehicle", label: "Vehicle" },
  { value: "appliance", label: "Appliance" },
  { value: "hvac", label: "HVAC unit" },
  { value: "key", label: "Key" },
  { value: "other", label: "Other" },
] as const;
export type EquipmentType = (typeof EQUIPMENT_TYPES)[number]["value"];

export const EQUIPMENT_STATUSES = [
  { value: "in_service", label: "In service" },
  { value: "in_repair", label: "In repair" },
  { value: "retired", label: "Retired" },
  { value: "lost", label: "Lost or missing" },
] as const;
export type EquipmentStatus = (typeof EQUIPMENT_STATUSES)[number]["value"];

export const HISTORY_KINDS = [
  { value: "service", label: "Service" },
  { value: "inspection", label: "Inspection" },
  { value: "repair", label: "Repair" },
  { value: "moved", label: "Moved" },
  { value: "assigned", label: "Assigned" },
  { value: "status", label: "Status" },
  { value: "note", label: "Note" },
] as const;
export type HistoryKind = (typeof HISTORY_KINDS)[number]["value"];

/** One line in an item's history: what happened, and when. Service, inspection and repair lines can carry what they cost. */
export interface AssetEvent {
  id: string;
  /** `YYYY-MM-DD`. */
  on: string;
  kind: HistoryKind;
  text: string;
  /** What it cost in whole dollars (service, inspection and repair lines only). */
  cost?: number | null;
  /** Written by AdFlo when a service was logged or a detail changed, rather than typed in. */
  auto?: boolean;
}

/** One piece of equipment or an asset: a tool, vehicle, appliance, HVAC unit or key. */
/** A warranty document linked from E-Files: only its id and name are kept here; the file stays in E-Files. */
export interface WarrantyDocument { id: string; name: string }

export interface Equipment {
  id: string;
  name: string;
  type: EquipmentType;
  /** Serial number, VIN, plate or key tag. */
  identifier: string;
  /** Where it is kept: a truck, a shop, a unit number. */
  location: string;
  /** Who has it. */
  assignedTo: string;
  status: EquipmentStatus;
  purchasedOn: string | null;
  warrantyEndsOn: string | null;
  /** Warranty paperwork linked from E-Files. */
  warrantyDocs?: WarrantyDocument[];
  /** The next service or maintenance date. */
  nextServiceOn: string | null;
  /** Repeat service this many days after it is logged. Absent or null: no repeat. */
  serviceEveryDays?: number | null;
  lastServiceOn?: string | null;
  /** The next inspection or certification date. */
  nextInspectionOn: string | null;
  /** Days before a service, inspection or the end of the warranty at which a reminder fires, like licenses. Absent: 30 and 7. */
  reminderDays?: number[];
  /** The vendor or shop that services it. */
  serviceVendor: string;
  notes: string;
  createdOn: string;
  /** What has happened to it, oldest first: services and repairs, moves, who has had it. */
  history?: AssetEvent[];
}
