// Service worker do Mandacaru: só mostra o aviso do dia (Web Push). Sem cache: o app continua
// sempre buscando a versão nova na rede.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  const dados = event.data ? event.data.json() : { title: "Mandacaru", body: "" };
  event.waitUntil(
    self.registration.showNotification(dados.title, {
      body: dados.body,
      // Mesma tag: o aviso novo substitui o anterior em vez de empilhar.
      tag: dados.tag || "rega",
      renotify: true,
      icon: "/icons/icon-192.png",
      badge: "/icons/badge-96.png",
      data: { url: dados.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    (async () => {
      const janelas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const janela of janelas) {
        if ("focus" in janela) {
          // Já está no jardim: só traz para a frente; ele se atualiza ao voltar.
          // Com o cadastro de uma planta aberto também: navegar perderia o que foi preenchido.
          const onde = new URL(janela.url).pathname;
          if (onde !== url && !onde.startsWith("/planta/")) await janela.navigate(url).catch(() => {});
          return janela.focus();
        }
      }
      return self.clients.openWindow(url);
    })(),
  );
});
