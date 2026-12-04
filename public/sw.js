// AdFlo service worker. Its only job is to let the browser offer "Add to Home Screen" / "Install app".
// It deliberately caches nothing: every request goes to the network as usual, so no records, pages or
// sign-in data are stored on the device by this worker.
self.addEventListener("fetch", () => {});
