// A painter: its own copy of the Blood module, off the main thread. It is handed a job and hands back two layers.
let wasm, mem, buf
self.onmessage = async ({ data: m }) => {
  if (m.module) { wasm = await open(m.module); return }
  while (!wasm) await new Promise((r) => setTimeout(r, 5))
  try {
    const photo = m.scan ? await scan(m.scan, m.w, m.h) : null
    const out = paint(wasm, m, photo)
    const a = shrink(out[0], m.w, m.h), b = shrink(out[1], m.w, m.h)
    self.postMessage({ id: m.id, sides: [a, b] }, [...a, ...b].map((x) => x.buffer))
  } catch (err) { self.postMessage({ id: m.id, error: String(err) }) }
}
// The same picture at every smaller size. Done here so the page never has to stop and do it.
function shrink(px, w, h) {
  const out = [px]
  while (w > 1 || h > 1) {
    const from = out.at(-1), W = Math.max(1, w >> 1), H = Math.max(1, h >> 1), to = new Uint8Array(W * H * 4), right = w > 1 ? 4 : 0, down = h > 1 ? w * 4 : 0
    for (let y = 0, o = 0; y < H; y++) for (let x = 0, i = y * 2 * w * 4; x < W; x++, i += 8) for (let c = 0; c < 4; c++, o++) { const k = i + c; to[o] = (from[k] + from[k + right] + from[k + down] + from[k + right + down] + 2) >> 2 }
    out.push(to); w = W; h = H
  }
  return out
}
async function open(module) {
  const env = Object.fromEntries(WebAssembly.Module.imports(module).map((i) => [i.name, () => 0]))
  const e = (await WebAssembly.instantiate(module, { env })).exports
  e.__wasm_call_ctors?.()
  return e
}
async function scan(url, w, h) {
  const r = await fetch(url)
  if (!r.ok) return null
  const img = await createImageBitmap(await r.blob())
  const g = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })
  g.imageSmoothingQuality = 'high'
  g.drawImage(img, 0, 0, w, h)
  return g.getImageData(0, 0, w, h).data
}
function paint(e, m, photo) {
  const n = m.w * m.h * 4, held = []
  const give = (v) => { if (!v || !v.length) return [0, 0]; const p = e.blood_alloc(v.byteLength, 16) >>> 0; held.push([p, v.byteLength]); new Uint8Array(e.memory.buffer, p, v.byteLength).set(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)); return [p, v.length] }
  const s = give(m.style), ph = give(photo), t = give(m.title.px), k = give(m.number.px)
  const a = e.blood_alloc(n, 16) >>> 0, b = e.blood_alloc(n, 16) >>> 0
  held.push([a, n], [b, n])
  const ok = e.ar_paint(m.card, ...s, m.w, m.h, ...ph, ...t, m.title.w, ...k, m.number.w, m.letter, a, n, b, n)
  const out = [new Uint8Array(e.memory.buffer, a, n).slice(), new Uint8Array(e.memory.buffer, b, n).slice()]
  for (const [p, q] of held) e.blood_free(p, q)
  if (!ok) throw Error('the painter refused')
  return out
}
