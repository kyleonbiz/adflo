/** Prints a finished page in a hidden frame, so the print sheet opens over this page without leaving the app. */
export function printPageHtml(html: string): void {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  frame.srcdoc = html;
  frame.onload = () => {
    const win = frame.contentWindow;
    win?.focus();
    // Let the photo finish drawing before the print sheet opens.
    const img = frame.contentDocument?.querySelector("img");
    const go = () => { win?.print(); setTimeout(() => frame.remove(), 1000); };
    if (img && !img.complete) img.addEventListener("load", go, { once: true }); else go();
  };
  document.body.appendChild(frame);
}
