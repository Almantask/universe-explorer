/**
 * Reads Mapbox Vector Tiles, the usual format for shapes on map tiles:
 * https://github.com/mapbox/vector-tile-spec/tree/master/2.1
 */

export interface VectorShape {
  properties: Record<string, string | number | boolean>;
  /** Each ring as x, y, x, y..., with y pointing south, not closed. Outer rings have a positive area, holes a negative one. */
  rings: Int32Array[];
}

export interface VectorLayer {
  /** Units across the tile. Shapes may reach a little outside it. */
  extent: number;
  shapes: VectorShape[];
}

const POLYGON = 3;
const text = new TextDecoder();

/** The layers that are asked for, with their polygons. */
export function readVectorTile(buffer: ArrayBuffer, wanted: string[]): Map<string, VectorLayer> {
  const layers = new Map<string, VectorLayer>();
  const tile = new Reader(new Uint8Array(buffer));
  tile.fields((field) => {
    if (field !== 3) return tile.skip();
    const body = tile.part();
    let name = '';
    let extent = 4096;
    const keys: string[] = [];
    const values: (string | number | boolean)[] = [];
    const features: Reader[] = [];
    body.fields((inner) => {
      if (inner === 1) name = body.string();
      else if (inner === 2) features.push(body.part());
      else if (inner === 3) keys.push(body.string());
      else if (inner === 4) values.push(readValue(body.part()));
      else if (inner === 5) extent = body.varint();
      else body.skip();
    });
    if (!wanted.includes(name)) return;
    const shapes = features.map((feature) => readShape(feature, keys, values)).filter((shape) => shape !== null);
    layers.set(name, { extent, shapes });
  });
  return layers;
}

function readShape(feature: Reader, keys: string[], values: (string | number | boolean)[]): VectorShape | null {
  const properties: VectorShape['properties'] = {};
  let type = 0;
  let rings: Int32Array[] = [];
  feature.fields((field) => {
    if (field === 2) {
      const tags = feature.part();
      while (!tags.done) properties[keys[tags.varint()]!] = values[tags.varint()]!;
    } else if (field === 3) type = feature.varint();
    else if (field === 4) rings = readRings(feature.part());
    else feature.skip();
  });
  return type === POLYGON && rings.length > 0 ? { properties, rings } : null;
}

function readRings(commands: Reader): Int32Array[] {
  const rings: Int32Array[] = [];
  let ring: number[] = [];
  let [x, y] = [0, 0];
  while (!commands.done) {
    const command = commands.varint();
    // 1 starts a ring, 2 adds corners to it, and 7 closes it.
    if ((command & 7) === 7) {
      if (ring.length >= 6) rings.push(Int32Array.from(ring));
      ring = [];
      continue;
    }
    for (let n = command >> 3; n > 0; n--) {
      x += commands.zigzag();
      y += commands.zigzag();
      ring.push(x, y);
    }
  }
  return rings;
}

function readValue(value: Reader): string | number | boolean {
  let found: string | number | boolean = '';
  value.fields((field) => {
    if (field === 1) found = value.string();
    else if (field === 2) found = value.float32();
    else if (field === 3) found = value.float64();
    else if (field === 4 || field === 5) found = value.varint();
    else if (field === 6) found = value.zigzag();
    else if (field === 7) found = value.varint() !== 0;
    else value.skip();
  });
  return found;
}

/** Steps through a protocol buffer. */
class Reader {
  private readonly bytes: Uint8Array;
  private readonly end: number;
  private at: number;
  private wire = 0;

  constructor(bytes: Uint8Array, at = 0, end = bytes.length) {
    this.bytes = bytes;
    this.at = at;
    this.end = end;
  }

  get done(): boolean {
    return this.at >= this.end;
  }

  /** Calls `visit` with the number of each field. It must read or skip that field. */
  fields(visit: (field: number) => void): void {
    while (!this.done) {
      const key = this.varint();
      this.wire = key & 7;
      visit(key >> 3);
    }
  }

  varint(): number {
    let [value, scale] = [0, 1];
    for (;;) {
      if (this.at >= this.end) throw new Error('The tile ends too early');
      const byte = this.bytes[this.at++]!;
      value += (byte & 127) * scale;
      if (byte < 128) return value;
      scale *= 128;
    }
  }

  zigzag(): number {
    const value = this.varint();
    return value % 2 ? -(value + 1) / 2 : value / 2;
  }

  part(): Reader {
    const length = this.varint();
    const start = this.at;
    this.at += length;
    if (this.at > this.end) throw new Error('The tile ends too early');
    return new Reader(this.bytes, start, this.at);
  }

  string(): string {
    const { bytes, at, end } = this.part();
    return text.decode(bytes.subarray(at, end));
  }

  float32(): number {
    this.at += 4;
    return new DataView(this.bytes.buffer, this.bytes.byteOffset + this.at - 4, 4).getFloat32(0, true);
  }

  float64(): number {
    this.at += 8;
    return new DataView(this.bytes.buffer, this.bytes.byteOffset + this.at - 8, 8).getFloat64(0, true);
  }

  skip(): void {
    if (this.wire === 0) this.varint();
    else if (this.wire === 1) this.at += 8;
    else if (this.wire === 2) this.part();
    else if (this.wire === 5) this.at += 4;
    else throw new Error(`Unknown kind of field: ${this.wire}`);
  }
}
