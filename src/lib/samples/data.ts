import { addDays, addMonths } from "@/lib/dates";
import type { Contact } from "@/lib/contacts/types";
import type { AssetEvent, Equipment, EquipmentStatus, EquipmentType } from "@/lib/equipment/types";
import type { Person, PersonKind } from "@/lib/people/types";
import type { Invoice } from "@/lib/invoices/types";
import type { License, LicenseCategory } from "@/lib/licenses/types";
import type { Project, Task } from "@/lib/projects/types";
import type { Vendor, VendorCategory, VendorDocument } from "@/lib/vendors/types";

/** One complete set of demo records, with every date worked out from `today` so each state is represented. */
export interface SampleRecords {
  invoices: Invoice[];
  licenses: License[];
  vendors: Vendor[];
  contacts: Contact[];
  projects: Project[];
  equipment: Equipment[];
  people: Person[];
}

export type SampleSetId = "contractor" | "property" | "small" | "large";

interface SampleSet {
  id: SampleSetId;
  label: string;
  blurb: string;
  build: (today: string) => SampleRecords;
}

const pick = <T,>(list: readonly T[], i: number): T => list[i % list.length]!;

/* ---------- builders shared by both sets ---------- */

function invoice(o: { n: number; id: string; client: string; description: string; cents: number; issuedAgo: number; termDays: number; status: Invoice["status"]; today: string; from: string; recurrence?: Invoice["recurrence"] }): Invoice {
  const issuedOn = addDays(o.today, -o.issuedAgo);
  return {
    id: o.id, number: `INV-${String(o.n).padStart(4, "0")}`, client: o.client, clientEmail: "", description: o.description,
    items: [{ description: o.description, qty: 1, rateCents: o.cents }], taxRate: 0,
    sender: { name: o.from, address: "", phone: "", email: "" }, paymentMethods: ["Bank transfer", "Check"],
    amountCents: o.cents, issuedOn, dueOn: addDays(issuedOn, o.termDays), status: o.status,
    paidOn: o.status === "paid" ? addDays(issuedOn, o.termDays - 3) : null,
    recurrence: o.recurrence ?? "none", reminderDays: [7, 1], notes: "",
  };
}

function license(o: { id: string; name: string; category: LicenseCategory; issuer: string; number: string; holder: string; expiresIn: number; termMonths: number; stage?: License["stage"]; missing?: boolean; today: string; cost?: number }): License {
  const expiresOn = addDays(o.today, o.expiresIn);
  return {
    id: o.id, name: o.name, category: o.category, issuer: o.issuer, number: o.number, holder: o.holder,
    issuedOn: addMonths(expiresOn, -o.termMonths), expiresOn, renewalTermMonths: o.termMonths,
    reminderDays: [90, 60, 30, 7], stage: o.stage ?? "not_started",
    requiredDocuments: [
      { id: `${o.id}-d0`, label: "Renewal application", received: !o.missing },
      { id: `${o.id}-d1`, label: "Renewal fee receipt", received: !o.missing && o.expiresIn > 30 },
    ],
    notes: "", verifiedOn: addDays(o.today, -20), renewalCost: o.cost ?? null,
  };
}

function vendor(o: { id: string; name: string; category: VendorCategory; contact: string; domain: string; status: Vendor["status"]; today: string; missing?: boolean; coiExpiresIn?: number; spend?: number; critical?: boolean; ago?: number }): Vendor {
  let seq = 0;
  const doc = (type: string, received: boolean, expiresIn: number | null = null): VendorDocument => ({
    id: `${o.id}-d${seq++}`, type, required: true,
    receivedOn: received ? addDays(o.today, -(o.ago ?? 120)) : null, expiresOn: received && expiresIn !== null ? addDays(o.today, expiresIn) : null,
  });
  return {
    id: o.id, name: o.name, category: o.category, contactName: o.contact, email: `ap@${o.domain}`, phone: "", taxId: "", notes: "",
    status: o.status, createdOn: addDays(o.today, -(o.ago ?? 120)),
    documents: [doc("W-9", !o.missing), doc("Certificate of insurance", !o.missing, o.coiExpiresIn ?? 200), doc("Master services agreement", !o.missing)],
    riskTier: o.critical ? "critical" : "standard", paymentTerms: "Net 30", annualSpend: o.spend ?? null, contractEndsOn: addDays(o.today, 200),
  };
}

function contact(id: string, name: string, company: string, category: Contact["category"], today: string, ago: number, contactedAgo: number | null): Contact {
  const slug = company.toLowerCase().replace(/[^a-z]+/g, "") || "example";
  return {
    id, name, company, category, email: `${name.toLowerCase().replace(/[^a-z]+/g, ".")}@${slug}.example`, phone: "", notes: "",
    lastContacted: contactedAgo === null ? "" : addDays(today, -contactedAgo), createdOn: addDays(today, -ago),
  };
}

function task(id: string, title: string, assignee: string, dueOn: string | null, done = false, doneOn: string | null = null): Task {
  return { id, title, assignee, dueOn, repeat: "none", done, doneOn, followUpId: null };
}

/* ---------- small shop: a handful of records, one clear story ---------- */

function smallSample(today: string): SampleRecords {
  const from = "Riverside Print & Sign";
  const inv = (n: number, client: string, description: string, cents: number, issuedAgo: number, status: Invoice["status"], termDays = 30) =>
    invoice({ n, id: `demo-inv-${n}`, client, description, cents, issuedAgo, termDays, status, today, from });
  return {
    invoices: [
      inv(101, "Maple Street Bakery", "Window graphics", 84_000, 45, "sent"),
      inv(102, "Cole & Daughters Plumbing", "Van lettering", 220_000, 34, "sent"),
      inv(103, "Harbor Dental", "Reception signage", 410_000, 20, "sent"),
      inv(104, "Maple Street Bakery", "Menu boards", 56_000, 60, "paid"),
      inv(105, "Greenway Landscaping", "Yard signs, 50-pack", 38_000, 1, "draft"),
    ],
    licenses: [
      license({ id: "demo-lic-1", name: "City business license", category: "business", issuer: "City Clerk", number: "BL-20418", holder: from, expiresIn: 21, termMonths: 12, stage: "in_progress", today }),
      license({ id: "demo-lic-2", name: "Sign installation permit", category: "permit", issuer: "County Building Dept", number: "SP-7731", holder: from, expiresIn: -6, termMonths: 24, missing: true, today }),
      license({ id: "demo-lic-3", name: "General liability insurance", category: "insurance", issuer: "Hartwell Insurance", number: "GL-55021", holder: from, expiresIn: 160, termMonths: 12, today }),
    ],
    vendors: [
      vendor({ id: "demo-v-1", name: "Brightline Vinyl Supply", category: "Supplies", contact: "Tom Brandt", domain: "brightline.example", status: "active", today, spend: 18_000 }),
      vendor({ id: "demo-v-2", name: "Quick Lift Rentals", category: "Equipment rental & leasing", contact: "Ana Ruiz", domain: "quicklift.example", status: "onboarding", today, missing: true, ago: 6 }),
      vendor({ id: "demo-v-3", name: "Keystone Accounting", category: "Accounting & tax", contact: "Mei Chen", domain: "keystone.example", status: "active", today, coiExpiresIn: -12 }),
    ],
    contacts: [
      contact("demo-c-1", "Linda Park", "Maple Street Bakery", "Customer", today, 200, 14),
      contact("demo-c-2", "Greg Cole", "Cole & Daughters Plumbing", "Customer", today, 150, 30),
      contact("demo-c-3", "Dr. Amir Haddad", "Harbor Dental", "Customer", today, 90, 8),
      contact("demo-c-4", "Rosa Delgado", "Greenway Landscaping", "Lead", today, 5, null),
      contact("demo-c-5", "Tom Brandt", "Brightline Vinyl Supply", "Vendor", today, 300, 40),
    ],
    projects: [{
      id: "demo-p-1", name: "Harbor Dental storefront", client: "Harbor Dental", description: "Design, approvals and install for the new storefront sign.",
      status: "active", startOn: addDays(today, -15), dueOn: addDays(today, 20), owner: "You",
      tasks: [
        task("demo-t-1", "Site measurements", "You", addDays(today, -10), true, addDays(today, -11)),
        task("demo-t-2", "Send proof for approval", "You", addDays(today, -1)),
        task("demo-t-3", "Order materials", "You", addDays(today, 4)),
        task("demo-t-4", "Schedule install crew", "You", addDays(today, 12)),
      ],
    }],
    equipment: [
      equipmentItem({ id: "demo-e-s1", name: "Ford Transit van", type: "vehicle", identifier: "1FTYR1ZM4KKA55109", location: "Shop lot", assignedTo: "Dana Wu", status: "in_service", today, purchasedAgo: 800, warrantyIn: -120, serviceIn: -6, serviceEvery: 90, lastServiceAgo: 96, serviceVendor: "Main Street Auto", history: [{ ago: 96, kind: "service", text: "Oil change and tire rotation", cost: 129 }] }),
      equipmentItem({ id: "demo-e-s2", name: "Roland large-format printer", type: "appliance", identifier: "SN-R7100-3392", location: "Print room", assignedTo: "", status: "in_service", today, purchasedAgo: 540, warrantyIn: 90, serviceIn: 14, serviceEvery: 180, lastServiceAgo: 166, serviceVendor: "Print Tech Services" }),
      equipmentItem({ id: "demo-e-s3", name: "Shop key set", type: "key", identifier: "KEY-SHOP-01", location: "Front counter", assignedTo: "Dana Wu", status: "in_service", today, purchasedAgo: 200, serviceVendor: "" }),
    ],
    people: [
      personItem({ id: "demo-ps-1", name: "Dana Wu", role: "Owner and designer", kind: "employee", startedAgo: 2100, email: "dana@riverside.example", phone: "", today }),
      personItem({ id: "demo-ps-2", name: "Chris Ortega", role: "Production and install", kind: "employee", startedAgo: 640, email: "chris@riverside.example", phone: "", today }),
      personItem({ id: "demo-ps-3", name: "Lena Brooks", role: "Vinyl and wrap installer", kind: "contractor", startedAgo: 180, email: "lena@brookswraps.example", phone: "", today }),
    ],
  };
}

/* ---------- contractor: a small roofing and remodeling company, the audience AdFlo is built for first ---------- */

function equipmentItem(o: { id: string; name: string; type: EquipmentType; identifier: string; location: string; assignedTo: string; status: EquipmentStatus; today: string; purchasedAgo: number; warrantyIn?: number | null; serviceIn?: number | null; serviceEvery?: number | null; lastServiceAgo?: number | null; inspectionIn?: number | null; serviceVendor: string; notes?: string; history?: { ago: number; kind: AssetEvent["kind"]; text: string; cost?: number | null }[] }): Equipment {
  const at = (ago: number) => addDays(o.today, -ago);
  return {
    id: o.id, name: o.name, type: o.type, identifier: o.identifier, location: o.location, assignedTo: o.assignedTo, status: o.status,
    purchasedOn: at(o.purchasedAgo), warrantyEndsOn: o.warrantyIn == null ? null : addDays(o.today, o.warrantyIn),
    nextServiceOn: o.serviceIn == null ? null : addDays(o.today, o.serviceIn), serviceEveryDays: o.serviceEvery ?? null,
    lastServiceOn: o.lastServiceAgo == null ? null : at(o.lastServiceAgo), nextInspectionOn: o.inspectionIn == null ? null : addDays(o.today, o.inspectionIn),
    reminderDays: [30, 7], serviceVendor: o.serviceVendor, notes: o.notes ?? "", createdOn: at(o.purchasedAgo),
    history: (o.history ?? []).map((h, i) => ({ id: `${o.id}-h${i}`, on: at(h.ago), kind: h.kind, text: h.text, cost: h.cost ?? null })),
  };
}

function personItem(o: { id: string; name: string; role: string; kind: PersonKind; startedAgo: number; endedAgo?: number | null; email: string; phone: string; notes?: string; today: string }): Person {
  return {
    id: o.id, name: o.name, role: o.role, kind: o.kind, status: o.endedAgo ? "former" : "active", email: o.email, phone: o.phone,
    startedOn: addDays(o.today, -o.startedAgo), endedOn: o.endedAgo ? addDays(o.today, -o.endedAgo) : null, notes: o.notes ?? "",
    createdOn: addDays(o.today, -o.startedAgo),
  };
}

function contractorSample(today: string): SampleRecords {
  const from = "Northline Roofing & Remodeling";
  const inv = (n: number, client: string, description: string, cents: number, issuedAgo: number, status: Invoice["status"], termDays = 30) =>
    invoice({ n, id: `demo-inv-${n}`, client, description, cents, issuedAgo, termDays, status, today, from });
  return {
    invoices: [
      inv(201, "Whitfield Residence", "Kitchen remodel, progress payment 2", 1_850_000, 41, "sent"),
      inv(202, "Oakmont Property Management", "Roof repair, Building C", 640_000, 36, "sent"),
      inv(203, "Greenway Apartments", "Gutter replacement", 312_000, 18, "sent"),
      inv(204, "Daniels Family", "Deck repair", 285_000, 62, "paid"),
      inv(205, "Hartwell Dental Office", "Storefront canopy install", 920_000, 70, "paid"),
      inv(206, "Whitfield Residence", "Kitchen remodel, progress payment 3", 1_850_000, 1, "draft"),
    ],
    licenses: [
      license({ id: "demo-lic-1", name: "State contractor license", category: "professional", issuer: "State Contractors Board", number: "CL-882140", holder: from, expiresIn: 26, termMonths: 24, stage: "in_progress", today }),
      license({ id: "demo-lic-2", name: "General liability insurance", category: "insurance", issuer: "Travelers", number: "GL-4471920", holder: from, expiresIn: 18, termMonths: 12, today }),
      license({ id: "demo-lic-3", name: "Workers’ compensation insurance", category: "insurance", issuer: "Liberty Mutual", number: "WC-5521908", holder: from, expiresIn: 140, termMonths: 12, today }),
      license({ id: "demo-lic-4", name: "City business license", category: "business", issuer: "City Clerk", number: "BL-20418", holder: from, expiresIn: -6, termMonths: 12, missing: true, today }),
      license({ id: "demo-lic-5", name: "Contractor surety bond", category: "policy", issuer: "Hartwell Surety", number: "BD-77120", holder: from, expiresIn: 200, termMonths: 12, today }),
    ],
    vendors: [
      vendor({ id: "demo-v-1", name: "Blue Ridge Electric", category: "Construction & trades", contact: "Sam Roe", domain: "blueridge.example", status: "active", today, spend: 46_000, coiExpiresIn: 12 }),
      vendor({ id: "demo-v-2", name: "Summit Concrete", category: "Construction & trades", contact: "Ana Ruiz", domain: "summitconcrete.example", status: "onboarding", today, missing: true, ago: 6 }),
      vendor({ id: "demo-v-3", name: "Brightline Lumber", category: "Supplies", contact: "Tom Brandt", domain: "brightline.example", status: "active", today, spend: 88_000 }),
      vendor({ id: "demo-v-4", name: "Keystone Plumbing", category: "Construction & trades", contact: "Mei Chen", domain: "keystone.example", status: "active", today, coiExpiresIn: -12 }),
    ],
    contacts: [
      contact("demo-c-1", "Jordan Whitfield", "Whitfield Residence", "Customer", today, 120, 4),
      contact("demo-c-2", "Priya Nair", "Oakmont Property Management", "Customer", today, 300, 12),
      contact("demo-c-3", "Dr. Amir Haddad", "Hartwell Dental Office", "Customer", today, 90, 40),
      contact("demo-c-4", "Rosa Delgado", "Greenway Apartments", "Customer", today, 60, 9),
      contact("demo-c-5", "Casey Daniels", "Daniels Family", "Lead", today, 5, null),
      contact("demo-c-6", "Sam Roe", "Blue Ridge Electric", "Vendor", today, 200, 14),
    ],
    people: [
      personItem({ id: "demo-pp-1", name: "Sam Okafor", role: "Lead roofer", kind: "employee", startedAgo: 1460, email: "sam.okafor@northline.example", phone: "", today }),
      personItem({ id: "demo-pp-2", name: "Priya Nair", role: "Office manager", kind: "employee", startedAgo: 960, email: "priya.nair@northline.example", phone: "", today }),
      personItem({ id: "demo-pp-3", name: "Dana Wu", role: "Estimator and project coordinator", kind: "employee", startedAgo: 420, email: "dana.wu@northline.example", phone: "", today }),
      personItem({ id: "demo-pp-4", name: "Tom Reyes", role: "Maintenance technician", kind: "employee", startedAgo: 730, email: "tom.reyes@northline.example", phone: "", today }),
      personItem({ id: "demo-pp-5", name: "Morgan Ellis", role: "Crew lead, Blue Ridge Electric", kind: "contractor", startedAgo: 300, email: "morgan.ellis@blueridge.example", phone: "", today }),
      personItem({ id: "demo-pp-6", name: "Jordan Blake", role: "Apprentice roofer", kind: "employee", startedAgo: 200, endedAgo: 25, email: "jordan.blake@northline.example", phone: "", today, notes: "Left the company. Keep the training records on file." }),
    ],
    equipment: [
      equipmentItem({ id: "demo-e-1", name: "Ford F-250 work truck", type: "vehicle", identifier: "1FTBF2B69NEA10482", location: "Truck 3, yard", assignedTo: "Sam Okafor", status: "in_service", today, purchasedAgo: 610, warrantyIn: -240, serviceIn: 9, serviceEvery: 90, lastServiceAgo: 81, serviceVendor: "Ridgeview Auto Service", history: [{ ago: 81, kind: "service", text: "Oil change, tire rotation, brake inspection", cost: 186 }, { ago: 170, kind: "repair", text: "Replaced alternator", cost: 642 }] }),
      equipmentItem({ id: "demo-e-2", name: "Hilti rotary hammer", type: "tool", identifier: "TL-0417", location: "Shop, bay 2", assignedTo: "", status: "in_repair", today, purchasedAgo: 430, warrantyIn: 60, serviceVendor: "Hilti Service Center", notes: "Drill chuck is slipping. Sent out for repair.", history: [{ ago: 3, kind: "repair", text: "Sent to Hilti Service Center" }] }),
      equipmentItem({ id: "demo-e-3", name: "Carrier rooftop HVAC unit", type: "hvac", identifier: "CR-48TC-2291", location: "Oakmont, Building C roof", assignedTo: "", status: "in_service", today, purchasedAgo: 1100, warrantyIn: 365, serviceIn: 40, serviceEvery: 180, lastServiceAgo: 140, inspectionIn: 25, serviceVendor: "Coastal Mechanical", history: [{ ago: 140, kind: "service", text: "Filters replaced, coil cleaned", cost: 310 }] }),
      equipmentItem({ id: "demo-e-4", name: "28 ft extension ladder", type: "tool", identifier: "LD-028", location: "Truck 3, roof rack", assignedTo: "Sam Okafor", status: "in_service", today, purchasedAgo: 900, inspectionIn: -4, serviceVendor: "Keystone Safety Co." }),
      equipmentItem({ id: "demo-e-5", name: "Building C master key set", type: "key", identifier: "KEY-OAK-C-01", location: "Office safe", assignedTo: "Priya Nair", status: "in_service", today, purchasedAgo: 300, serviceVendor: "", notes: "Four copies: office, property manager, two crew leads." }),
      equipmentItem({ id: "demo-e-6", name: "Air compressor, 60 gal", type: "appliance", identifier: "SN-884512", location: "Shop, bay 1", assignedTo: "", status: "retired", today, purchasedAgo: 2400, warrantyIn: -900, serviceVendor: "Ridgeview Auto Service", notes: "Retired after the pump failed. Replacement ordered." }),
    ],
    projects: [{
      id: "demo-p-1", name: "Whitfield kitchen remodel", client: "Whitfield Residence", description: "Demolition, rough-in, cabinets, countertops and final inspection.",
      status: "active", startOn: addDays(today, -40), dueOn: addDays(today, 24), owner: "You",
      tasks: [
        task("demo-t-1", "Pull the building permit", "You", addDays(today, -36), true, addDays(today, -37)),
        task("demo-t-2", "Schedule electrical rough-in inspection", "You", addDays(today, -1)),
        task("demo-t-3", "Order countertops", "You", addDays(today, 5)),
        task("demo-t-4", "Collect updated COI from Blue Ridge Electric", "You", addDays(today, 7)),
        task("demo-t-5", "Final inspection and punch list", "You", addDays(today, 22)),
      ],
    }],
  };
}

/* ---------- property manager: a small residential management company, the secondary audience ---------- */

function propertySample(today: string): SampleRecords {
  const from = "Cedar Row Property Management";
  const inv = (n: number, client: string, description: string, cents: number, issuedAgo: number, status: Invoice["status"], termDays = 30) =>
    invoice({ n, id: `demo-inv-${n}`, client, description, cents, issuedAgo, termDays, status, today, from });
  return {
    invoices: [
      inv(301, "Maple Court Owners LLC", "Management fee, this month", 420_000, 35, "sent"),
      inv(302, "Riverside Lofts Association", "Management fee, this month", 560_000, 33, "sent"),
      inv(303, "Oak Terrace Partners", "Tenant placement fee, Unit 4A", 180_000, 14, "sent"),
      inv(304, "Maple Court Owners LLC", "Management fee, last month", 420_000, 66, "paid"),
      inv(305, "Riverside Lofts Association", "Annual inspection coordination", 240_000, 80, "paid"),
      inv(306, "Oak Terrace Partners", "Management fee, this month", 380_000, 1, "draft"),
    ],
    licenses: [
      license({ id: "demo-lic-1", name: "Property management license", category: "professional", issuer: "State Real Estate Commission", number: "PM-330412", holder: from, expiresIn: 34, termMonths: 24, stage: "in_progress", today }),
      license({ id: "demo-lic-2", name: "Property liability insurance", category: "insurance", issuer: "Chubb", number: "PL-9921047", holder: from, expiresIn: 21, termMonths: 12, today }),
      license({ id: "demo-lic-3", name: "Employee dishonesty (fidelity) bond", category: "insurance", issuer: "Travelers", number: "FB-221904", holder: from, expiresIn: 150, termMonths: 12, today }),
      license({ id: "demo-lic-4", name: "Rental property registration, Riverside Lofts", category: "registration", issuer: "City Housing Department", number: "RR-4418", holder: "Riverside Lofts Association", expiresIn: -8, termMonths: 12, missing: true, today }),
      license({ id: "demo-lic-5", name: "Fire safety inspection, Maple Court", category: "permit", issuer: "Local Fire Marshal", number: "FS-20771", holder: "Maple Court Owners LLC", expiresIn: 70, termMonths: 12, today }),
      license({ id: "demo-lic-6", name: "Elevator inspection certificate, Riverside Lofts", category: "permit", issuer: "State Inspection Office", number: "EL-5530", holder: "Riverside Lofts Association", expiresIn: 12, termMonths: 12, today }),
    ],
    vendors: [
      vendor({ id: "demo-v-1", name: "Summit HVAC Services", category: "Construction & trades", contact: "Lena Ortiz", domain: "summithvac.example", status: "active", today, spend: 38_000, coiExpiresIn: 15 }),
      vendor({ id: "demo-v-2", name: "Brightwater Plumbing", category: "Construction & trades", contact: "Dev Patel", domain: "brightwater.example", status: "active", today, spend: 27_000, coiExpiresIn: -9 }),
      vendor({ id: "demo-v-3", name: "Greenleaf Landscaping", category: "Supplies", contact: "Maria Gomez", domain: "greenleaf.example", status: "onboarding", today, missing: true, ago: 5 }),
      vendor({ id: "demo-v-4", name: "Northgate Locksmith", category: "Security services", contact: "Ray Kim", domain: "northgate.example", status: "active", today, spend: 9_000 }),
      vendor({ id: "demo-v-5", name: "Clearview Pest Control", category: "Waste & recycling", contact: "Ana Silva", domain: "clearview.example", status: "active", today, spend: 6_500 }),
    ],
    contacts: [
      contact("demo-c-1", "Elaine Marsh", "Maple Court Owners LLC", "Customer", today, 400, 6),
      contact("demo-c-2", "Victor Hale", "Riverside Lofts Association", "Customer", today, 330, 11),
      contact("demo-c-3", "Grace Tan", "Oak Terrace Partners", "Customer", today, 120, 3),
      contact("demo-c-4", "Noah Brooks", "Maple Court, Unit 2C", "Other", today, 200, 25),
      contact("demo-c-5", "Fatima Ali", "Prospective owner", "Lead", today, 7, null),
      contact("demo-c-6", "Lena Ortiz", "Summit HVAC Services", "Vendor", today, 260, 18),
    ],
    people: [
      personItem({ id: "demo-pp-1", name: "Dana Whitfield", role: "Property manager", kind: "employee", startedAgo: 1300, email: "dana.whitfield@cedarrow.example", phone: "", today }),
      personItem({ id: "demo-pp-2", name: "Marcus Lee", role: "Maintenance supervisor", kind: "employee", startedAgo: 900, email: "marcus.lee@cedarrow.example", phone: "", today }),
      personItem({ id: "demo-pp-3", name: "Sofia Reyes", role: "Leasing agent", kind: "employee", startedAgo: 380, email: "sofia.reyes@cedarrow.example", phone: "", today }),
      personItem({ id: "demo-pp-4", name: "Ben Carter", role: "On-call maintenance technician", kind: "contractor", startedAgo: 250, email: "ben.carter@cedarrow.example", phone: "", today }),
      personItem({ id: "demo-pp-5", name: "Hannah Cole", role: "Leasing assistant", kind: "employee", startedAgo: 210, endedAgo: 30, email: "hannah.cole@cedarrow.example", phone: "", today, notes: "Left the company. Keep her signed forms on file." }),
    ],
    equipment: [
      equipmentItem({ id: "demo-e-1", name: "Maple Court rooftop HVAC unit", type: "hvac", identifier: "TR-YZC-5520", location: "Maple Court, roof", assignedTo: "", status: "in_service", today, purchasedAgo: 1500, warrantyIn: 120, serviceIn: 14, serviceEvery: 180, lastServiceAgo: 166, inspectionIn: 40, serviceVendor: "Summit HVAC Services", history: [{ ago: 166, kind: "service", text: "Filters replaced, coils cleaned" }] }),
      equipmentItem({ id: "demo-e-2", name: "Riverside Lofts boiler", type: "hvac", identifier: "BLR-7721", location: "Riverside Lofts, basement", assignedTo: "", status: "in_service", today, purchasedAgo: 2800, warrantyIn: -600, serviceIn: -5, serviceEvery: 365, lastServiceAgo: 370, inspectionIn: 12, serviceVendor: "Summit HVAC Services" }),
      equipmentItem({ id: "demo-e-3", name: "Refrigerator, Maple Court Unit 2C", type: "appliance", identifier: "SN-GE-48812", location: "Maple Court, Unit 2C", assignedTo: "Noah Brooks", status: "in_service", today, purchasedAgo: 700, warrantyIn: 25, serviceVendor: "Metro Appliance Repair" }),
      equipmentItem({ id: "demo-e-4", name: "Dishwasher, Oak Terrace Unit 4A", type: "appliance", identifier: "SN-WP-90314", location: "Oak Terrace, Unit 4A", assignedTo: "", status: "in_repair", today, purchasedAgo: 900, warrantyIn: -120, serviceVendor: "Metro Appliance Repair", notes: "Not draining. Repair booked before the next tenant moves in.", history: [{ ago: 2, kind: "repair", text: "Technician booked" }] }),
      equipmentItem({ id: "demo-e-5", name: "Maple Court master key set", type: "key", identifier: "KEY-MC-01", location: "Office safe", assignedTo: "Dana Whitfield", status: "in_service", today, purchasedAgo: 800, serviceVendor: "", notes: "Four copies: office, maintenance, leasing, emergency lockbox." }),
      equipmentItem({ id: "demo-e-6", name: "Maintenance van", type: "vehicle", identifier: "1FTBR1C80MKA33120", location: "Riverside Lofts lot", assignedTo: "Marcus Lee", status: "in_service", today, purchasedAgo: 540, warrantyIn: 200, serviceIn: 20, serviceEvery: 120, lastServiceAgo: 100, serviceVendor: "Ridgeview Auto Service" }),
    ],
    projects: [{
      id: "demo-p-1", name: "Maple Court Unit 2C turnover", client: "Maple Court Owners LLC", description: "Move-out inspection, repairs, paint, new locks and the move-in inspection.",
      status: "active", startOn: addDays(today, -9), dueOn: addDays(today, 12), owner: "You",
      tasks: [
        task("demo-t-1", "Complete the move-out inspection and photos", "You", addDays(today, -8), true, addDays(today, -8)),
        task("demo-t-2", "Book the dishwasher repair", "You", addDays(today, -1)),
        task("demo-t-3", "Collect a certificate of insurance from Brightwater Plumbing", "You", addDays(today, 4)),
        task("demo-t-4", "Re-key the locks and log the keys", "You", addDays(today, 8)),
        task("demo-t-5", "Do the move-in inspection with the new tenant", "You", addDays(today, 11)),
      ],
    }, {
      id: "demo-p-2", name: "Riverside Lofts annual inspections", client: "Riverside Lofts Association", description: "Notice to tenants, unit inspections, elevator and boiler certificates.",
      status: "active", startOn: addDays(today, -14), dueOn: addDays(today, 31), owner: "You",
      tasks: [
        task("demo-t-6", "Give tenants written notice to enter", "You", addDays(today, -7), true, addDays(today, -9)),
        task("demo-t-7", "Renew the rental property registration", "You", addDays(today, -2)),
        task("demo-t-8", "Schedule the elevator inspection", "You", addDays(today, 6)),
        task("demo-t-9", "Inspect all units and file the reports", "You", addDays(today, 28)),
      ],
    }],
  };
}

/* ---------- large regulated company: many people, many records, plenty overdue ---------- */

const CLIENTS = ["Northwind Health System", "Contoso Energy", "Fabrikam Logistics", "Tailspin Aerospace", "Adventure Works Retail", "Wingtip Financial", "Litware Pharma", "Proseware Telecom", "Lucerne Foods", "Margie’s Travel Group", "Alpine Ski House", "Woodgrove Bank"];
const SERVICES = ["Quarterly compliance audit", "Quarterly facilities maintenance", "Managed IT services", "Regulatory filing support", "Training program delivery", "Equipment calibration", "Security assessment", "Staffing, contract labor"];
const VENDOR_NAMES: [string, VendorCategory][] = [
  ["Atlas Facilities Group", "Facilities & maintenance"], ["Beacon Security Services", "Security services"], ["Cobalt IT Solutions", "IT services & support"],
  ["Delta Freight Lines", "Freight & shipping"], ["Evergreen Waste Systems", "Waste & recycling"], ["Frontier Staffing", "Human resources & staffing"],
  ["Granite Legal LLP", "Legal services"], ["Helix Lab Supply", "Research & laboratory"], ["Ironwood Engineering", "Engineering"],
  ["Juniper Benefits Admin", "Payroll & benefits"], ["Keystone Insurance Brokers", "Insurance"], ["Lakeshore Catering", "Catering & food service"],
  ["Meridian Telecom", "Telecommunications"], ["Northstar Fleet Services", "Vehicles & fleet"], ["Orchid Environmental", "Environmental services"],
  ["Pinnacle Packaging", "Packaging"], ["Quartz Software Licensing", "Software"], ["Ridgeline Construction", "Construction & trades"],
  ["Summit Training Partners", "Education & training"], ["Tidewater Equipment Rental", "Equipment rental & leasing"], ["Union Print & Promo", "Printing & promotional products"],
  ["Vantage Consulting", "Consulting"], ["Westbrook Uniforms", "Uniforms & apparel"], ["Xenon Medical Supply", "Healthcare & medical"],
  ["Yellowstone Raw Materials", "Manufacturing & raw materials"], ["Zephyr Energy Services", "Energy & utilities"], ["Apex Accounting & Tax", "Accounting & tax"],
  ["Bluebird Translation", "Translation & language services"], ["Crestview Cleaning", "Cleaning & janitorial"], ["Driftwood Marketing", "Advertising & marketing"],
  ["Elmwood Real Estate", "Real estate & leasing"], ["Foxglove Design Studio", "Architecture & design"], ["Glacier Hardware", "IT hardware & equipment"],
  ["Harvest Supply Co.", "Agriculture & food supply"], ["Inlet Logistics", "Logistics"], ["Jasper Office Furniture", "Furniture & fixtures"],
];
const PEOPLE = ["Alex Morgan", "Priya Nair", "Sam Okafor", "Jordan Blake", "Casey Lin", "Taylor Reyes", "Morgan Ellis", "Riley Chen", "Devon Hart", "Jamie Ortiz", "Quinn Foster", "Avery Stone"];
const LICENSE_KINDS: [string, LicenseCategory, string][] = [
  ["State operating license", "business", "Department of Commerce"], ["Hazardous materials permit", "permit", "EPA Region 4"], ["Fire safety certificate", "certification", "Fire Marshal"],
  ["Professional engineer license", "professional", "State Board of Engineers"], ["OSHA training certification", "certification", "OSHA"], ["Pharmacy wholesale license", "professional", "Board of Pharmacy"],
  ["Commercial auto policy", "insurance", "Keystone Insurance"], ["Workers’ compensation policy", "insurance", "Keystone Insurance"], ["Cyber liability policy", "policy", "Cobalt Underwriters"],
  ["Air quality permit", "permit", "State Environmental Agency"], ["Wastewater discharge permit", "permit", "Water Quality Board"], ["Food handler registration", "registration", "County Health"],
  ["Elevator inspection certificate", "certification", "State Labor Dept"], ["Data protection registration", "registration", "Privacy Authority"],
];
const SITES = ["Nashville HQ", "Memphis plant", "Atlanta distribution", "Dallas office", "Phoenix lab", "Denver depot"];

function largeSample(today: string): SampleRecords {
  const from = "Meridian Industrial Group";
  const invoices = Array.from({ length: 48 }, (_, i): Invoice => {
    const status: Invoice["status"] = i % 11 === 10 ? "draft" : i % 7 === 6 ? "void" : i < 18 ? "paid" : "sent";
    return invoice({
      n: 2000 + i, id: `demo-inv-${i}`, client: pick(CLIENTS, i * 5 + 1), description: `${pick(SERVICES, i)}${i % 8 === 0 ? ` (part ${(i % 4) + 1})` : ""}`,
      cents: (40 + ((i * 37) % 460)) * 100_00 / 10, issuedAgo: 5 + i * 3, termDays: i % 3 === 0 ? 45 : 30, status, today, from,
      recurrence: i % 9 === 0 ? "quarterly" : "none",
    });
  });
  const licenses = Array.from({ length: 28 }, (_, i): License => {
    const [name, category, issuer] = pick(LICENSE_KINDS, i);
    const site = pick(SITES, i);
    const expiresIn = [-14, 9, 25, 48, 75, 110, 160, 240, 330, -3, 18, 62][i % 12]! + Math.floor(i / 12) * 40;
    return license({
      id: `demo-lic-${i}`, name: `${name}, ${site}`, category, issuer, number: `${issuer.slice(0, 2).toUpperCase()}-${40_000 + i * 137}`, holder: from,
      expiresIn, termMonths: category === "insurance" ? 12 : 24, today, stage: expiresIn < 60 && expiresIn > 0 && i % 2 ? "in_progress" : "not_started",
      missing: expiresIn < 30 && i % 3 === 0, cost: category === "insurance" ? 18_000 : 450 + (i % 5) * 300,
    });
  });
  const vendors = VENDOR_NAMES.map(([name, category], i): Vendor => vendor({
    id: `demo-v-${i}`, name, category, contact: pick(PEOPLE, i + 3), domain: `${name.split(" ")[0]!.toLowerCase()}.example`,
    status: i % 12 === 11 ? "inactive" : i % 6 === 5 ? "onboarding" : "active", today, missing: i % 6 === 5,
    coiExpiresIn: [200, 14, -9, 90, 365, 40][i % 6], spend: 12_000 + ((i * 7919) % 400) * 1_000, critical: i % 5 === 0, ago: 30 + i * 9,
  }));
  const companies = [...CLIENTS, ...VENDOR_NAMES.slice(0, 12).map(([n]) => n)];
  const contacts = Array.from({ length: 80 }, (_, i): Contact => {
    const first = ["Alex", "Priya", "Sam", "Jordan", "Casey", "Taylor", "Morgan", "Riley", "Devon", "Jamie"][i % 10]!;
    const last = ["Nguyen", "Patel", "Okafor", "Silva", "Kim", "Reyes", "Hughes", "Ortiz", "Novak", "Larsen", "Weber", "Haas"][Math.floor(i / 7) % 12]!;
    return contact(`demo-c-${i}`, `${first} ${last}`, pick(companies, i * 3), i < 24 ? "Vendor" : i % 9 === 0 ? "Lead" : i % 13 === 0 ? "Partner" : "Customer", today, 20 + i * 4, i % 6 === 5 ? null : (i * 5) % 120);
  });
  const projectNames = ["Annual compliance audit", "Plant expansion permits", "ERP migration", "Vendor consolidation", "Safety recertification", "New hire onboarding wave", "Data center move", "Insurance renewal", "Quality system upgrade", "Q4 financial close"];
  const projects = projectNames.map((name, i): Project => ({
    id: `demo-p-${i}`, name, client: pick(CLIENTS, i * 2), description: `${name} across ${pick(SITES, i)} and ${pick(SITES, i + 2)}.`,
    status: i === 9 ? "completed" : i % 5 === 4 ? "on_hold" : i % 4 === 0 ? "planning" : "active", startOn: addDays(today, -60 + i * 4), dueOn: addDays(today, -10 + i * 14),
    owner: pick(PEOPLE, i),
    tasks: Array.from({ length: 6 }, (_, t) => {
      const done = i === 9 || t < (i % 4);
      const dueOn = addDays(today, -12 + t * 6 + i * 2 - (i % 3) * 5);
      return task(`demo-t-${i}-${t}`, `${["Draft scope", "Collect documents", "Review with legal", "Submit to regulator", "Brief stakeholders", "Close out and file"][t]}`, pick(PEOPLE, i + t), dueOn, done, done ? addDays(dueOn, -1) : null);
    }),
  }));
  return {
    invoices, licenses, vendors, contacts, projects,
    people: [
      personItem({ id: "demo-pl-1", name: "Morgan Ellis", role: "Plant operations director", kind: "employee", startedAgo: 3100, email: "morgan.ellis@meridian.example", phone: "", today }),
      personItem({ id: "demo-pl-2", name: "Tom Reyes", role: "Maintenance supervisor", kind: "employee", startedAgo: 1890, email: "tom.reyes@meridian.example", phone: "", today }),
      personItem({ id: "demo-pl-3", name: "Priya Nair", role: "Compliance lead", kind: "employee", startedAgo: 1200, email: "priya.nair@meridian.example", phone: "", today }),
      personItem({ id: "demo-pl-4", name: "Riley Chen", role: "Shift lead, Plant 2", kind: "employee", startedAgo: 760, email: "riley.chen@meridian.example", phone: "", today }),
      personItem({ id: "demo-pl-5", name: "Devon Hart", role: "Forklift operator", kind: "employee", startedAgo: 410, endedAgo: 40, email: "devon.hart@meridian.example", phone: "", today, notes: "Moved to another site. Forklift certification is on file." }),
    ],
    equipment: [
      equipmentItem({ id: "demo-e-l1", name: "Forklift, 5,000 lb", type: "vehicle", identifier: "FL-2201", location: "Plant 2, dock", assignedTo: "Shift B", status: "in_service", today, purchasedAgo: 1500, warrantyIn: -300, serviceIn: 3, serviceEvery: 90, lastServiceAgo: 87, inspectionIn: -2, serviceVendor: "Lift Works Inc.", history: [{ ago: 87, kind: "service", text: "Hydraulic fluid and chain service", cost: 420 }] }),
      equipmentItem({ id: "demo-e-l2", name: "Rooftop HVAC, Plant 2", type: "hvac", identifier: "CR-50XC-7741", location: "Plant 2 roof", assignedTo: "", status: "in_service", today, purchasedAgo: 2100, warrantyIn: 200, serviceIn: 22, serviceEvery: 180, lastServiceAgo: 158, inspectionIn: 40, serviceVendor: "Coastal Mechanical", history: [{ ago: 158, kind: "service", text: "Belt and filter replacement", cost: 585 }] }),
      equipmentItem({ id: "demo-e-l3", name: "Pressure washer", type: "tool", identifier: "PW-0093", location: "Maintenance cage", assignedTo: "Tom Reyes", status: "in_repair", today, purchasedAgo: 700, serviceVendor: "Keystone Equipment", notes: "Pump seal leaking. Waiting on part." }),
      equipmentItem({ id: "demo-e-l4", name: "Fire extinguisher, bay 4", type: "other", identifier: "FE-4-07", location: "Bay 4 wall", assignedTo: "", status: "in_service", today, purchasedAgo: 1200, serviceVendor: "Safe Fire Systems", serviceIn: -11, serviceEvery: 365, lastServiceAgo: 354, inspectionIn: 60 }),
      equipmentItem({ id: "demo-e-l5", name: "Company car, Chevy Equinox", type: "vehicle", identifier: "2GNAXUEV8K6172233", location: "Visitor lot", assignedTo: "Morgan Ellis", status: "in_service", today, purchasedAgo: 420, warrantyIn: 480, serviceIn: 60, serviceEvery: 120, lastServiceAgo: 60, serviceVendor: "Main Street Auto" }),
      equipmentItem({ id: "demo-e-l6", name: "Plant 1 master key set", type: "key", identifier: "KEY-P1-MASTER", location: "Security office", assignedTo: "Security desk", status: "lost", today, purchasedAgo: 900, serviceVendor: "", notes: "One copy reported missing. Core rekey requested." }),
    ],
  };
}

export const SAMPLE_SETS: SampleSet[] = [
  { id: "contractor", label: "Contractor", blurb: "A roofing and remodeling company: 6 invoices, 5 licenses and insurance policies, 4 subcontractors, 6 contacts, 6 pieces of equipment and a kitchen remodel. One expired license, insurance expiring soon, a certificate to chase.", build: contractorSample },
  { id: "property", label: "Property manager", blurb: "A residential property management company: 6 invoices, 6 licenses, inspections and insurance policies, 5 maintenance vendors, 6 contacts, 6 appliances, HVAC units, keys and vehicles, and a unit turnover and annual inspections. One lapsed rental registration, insurance and an elevator certificate expiring soon, a vendor certificate to chase.", build: propertySample },
  { id: "small", label: "Small shop", blurb: "A local sign shop: 5 invoices, 3 licenses, 3 vendors, 5 contacts and one active project. One overdue permit, one late invoice.", build: smallSample },
  { id: "large", label: "Large regulated company", blurb: "A multi-site industrial group: 48 invoices, 28 licenses, 36 vendors, 80 contacts and 10 projects with owners. Plenty overdue, expiring and missing documents.", build: largeSample },
];
