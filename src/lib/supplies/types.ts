export const SUPPLY_CATEGORIES = [
  "Fasteners & hardware", "Electrical", "Plumbing", "Safety gear", "Cleaning", "Office", "Consumables", "Other",
] as const;
export type SupplyCategory = (typeof SUPPLY_CATEGORIES)[number];

/**
 * Something the business keeps on hand and runs out of: screws, wire, gloves, paper towels. An administrative list of how much is left and
 * when to reorder. It tracks no costs or stock value, and individual tools and vehicles belong in Equipment.
 */
export interface Supply {
  id: string;
  name: string;
  category: SupplyCategory;
  /** Older records may carry a unit such as "box"; it is no longer asked for or shown. */
  unit?: string;
  onHand: number;
  /** At or below this many, it is running low. 0 means no alert. */
  reorderAt: number;
  /** The amount to buy up to when reordering. Empty means twice the reorder level. */
  restockTo?: number | null;
  /** Where it is kept: "Truck 2", "Shop shelf B". */
  location: string;
  /** Who it is usually bought from, free text. */
  supplier: string;
  note: string;
  /** The day the count last changed. */
  countedOn: string;
  createdOn: string;
}
