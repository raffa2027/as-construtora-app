// Faz o app instalado abrir depressa e sem internet. Só guarda os arquivos do próprio site:
// os dados (Supabase) passam direto, sem cópia aqui.
const CAIXA = 'as-obras-v1'

self.addEventListener('install', (evento) => {
  evento.waitUntil(caches.open(CAIXA).then((caixa) => caixa.add('/')).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((nomes) => Promise.all(nomes.filter((nome) => nome !== CAIXA).map((nome) => caches.delete(nome))))
      .then(() => self.clients.claim()),
  )
})

async function guardar(chave, resposta) {
  if (resposta.ok) await (await caches.open(CAIXA)).put(chave, resposta.clone())
  return resposta
}

self.addEventListener('fetch', (evento) => {
  const pedido = evento.request
  const url = new URL(pedido.url)
  if (pedido.method !== 'GET' || url.origin !== self.location.origin) return
  // A página vem sempre da rede, para a versão nova entrar logo; a cópia só vale sem internet.
  if (pedido.mode === 'navigate') {
    evento.respondWith(fetch(pedido).then((resposta) => guardar('/', resposta)).catch(() => caches.match('/')))
    return
  }
  // Os arquivos destas pastas mudam de nome a cada versão: pode usar a cópia.
  if (url.pathname.startsWith('/_expo/static/') || url.pathname.startsWith('/assets/')) {
    evento.respondWith(caches.match(pedido).then((copia) => copia ?? fetch(pedido).then((resposta) => guardar(pedido, resposta))))
  }
})
