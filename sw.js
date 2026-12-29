// Retire the former .com password worker for returning visitors. The other domains are independent.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => event.waitUntil((async () => {
  await self.registration.unregister();
  for (const page of await self.clients.matchAll({type:"window"})) await page.navigate(page.url);
})()));
