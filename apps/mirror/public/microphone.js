// Passes microphone sound to the page in small blocks of 16-bit samples.
class Microphone extends AudioWorkletProcessor {
  constructor() {
    super()
    this.block = new Int16Array(1600)
    this.filled = 0
  }

  process([input]) {
    for (const sample of input[0] ?? []) {
      this.block[this.filled++] = Math.max(-1, Math.min(1, sample)) * 32767
      if (this.filled === this.block.length) {
        this.port.postMessage(this.block.slice().buffer)
        this.filled = 0
      }
    }
    return true
  }
}

registerProcessor('microphone', Microphone)
