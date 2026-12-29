// A list of numbers on four bytes each. An ordinary list takes eight, and as much again each time it grows.
export class Numbers {
  constructor(of = Float32Array) { this.list = new of(1024); this.length = 0; }
  push(...values) {
    if (this.length + values.length > this.list.length) { const more = new this.list.constructor(this.list.length * 2); more.set(this.list); this.list = more; }
    for (const v of values) this.list[this.length++] = v;
  }
  // The list at its right size.
  done() { return this.list.slice(0, this.length); }
}
