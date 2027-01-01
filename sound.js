// The sound engine: the same Blood module again, on the audio thread.
registerProcessor('arcanum', class extends AudioWorkletProcessor {
  constructor({ processorOptions: o }) {
    super()
    const env = Object.fromEntries(WebAssembly.Module.imports(o.module).map((i) => [i.name, () => 0]))
    const e = this.e = new WebAssembly.Instance(o.module, { env }).exports
    e.__wasm_call_ctors?.()
    this.h = e.ar_sound_open(sampleRate, o.seed)
    this.p = e.blood_alloc(1024 * 8, 16) >>> 0
    for (const m of o.first) e.ar_sound_tell(this.h, ...m)
    this.port.onmessage = ({ data }) => {
      if (!data.cards) return e.ar_sound_tell(this.h, ...data)
      const n = data.cards.length, p = e.blood_alloc(n * 4, 16) >>> 0
      new Float32Array(e.memory.buffer, p, n).set(data.cards)
      e.ar_sound_cards(this.h, p, n); e.blood_free(p, n * 4)
    }
  }
  process(_, [out]) {
    const n = out[0].length
    this.e.ar_sound_fill(this.h, this.p, n * 2, n)
    const v = new Float32Array(this.e.memory.buffer, this.p, n * 2), r = out[1] || out[0]
    for (let i = 0; i < n; i++) { out[0][i] = v[i * 2]; r[i] = v[i * 2 + 1] }
    return true
  }
})
