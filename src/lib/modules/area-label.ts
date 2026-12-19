/**
 * What an area or kind is called on screen. Records saved earlier (activity entries, reminders, calendar items) say
 * "Documents", and that stays what is stored so nothing already saved changes; the modules are now called E-Files and Inventory,
 * so wherever one of those is shown to a person it goes through here.
 */
export const areaLabel = (area: string): string => (area === "Documents" ? "E-Files" : area === "Supplies" ? "Inventory" : area);
