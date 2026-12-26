import type { Vector3 } from 'three';

/** How near to straight ahead counts as on course, in radians. */
export const ON_COURSE = 0.07;
/** The disc lies on the dashboard, so it is seen at an angle: this high for its width. */
export const FLATTENED = 0.72;
/** About where the edge of the window is, as a share of the way from straight ahead to right behind. */
const WINDOW = 0.33;

/** The frame of the window leans outwards from its top, and is out of sight from this share of the way down. */
export const FRAME_ENDS = 0.62;
/** How far that frame reaches in from each side of a page this wide, from 0 at the top of the window to 1 at the bottom. */
export const frameInset = (width: number, down: number): number => Math.min(90, 0.11 * width) * Math.max(0, 1 - Math.max(0, down) / FRAME_ENDS);

/** A dot on the radar. Straight ahead is in the middle and right behind at the edge, 1 away from it. */
export interface Blip {
  x: number;
  y: number;
}

/** Where to put something on the radar, so that pushing the stick towards it turns the ship to it. `towards` points there along the camera's axes. */
export function blipOf(towards: Vector3): Blip {
  const aside = Math.hypot(towards.x, towards.y);
  // Spread out near the middle, where it matters most.
  const reach = Math.sqrt(Math.atan2(aside, -towards.z) / Math.PI);
  // Right behind, any way round is as good.
  return aside > 1e-9 * Math.abs(towards.z) ? { x: (towards.x / aside) * reach, y: (towards.y / aside) * reach } : { x: towards.z > 0 ? 1 : 0, y: 0 };
}

/** How far from straight ahead something is, in radians. */
export const offCourse = ({ x, y }: Blip): number => (x * x + y * y) * Math.PI;

export interface RadarPicture {
  course: Blip;
  /** Dots, 2 pixels in radius unless they say otherwise. */
  others: (Blip & { color: string; size?: number })[];
}

type Pen = CanvasRenderingContext2D;

function circle(pen: Pen, x: number, y: number, size: number): void {
  pen.beginPath();
  pen.arc(x, y, size, 0, 2 * Math.PI);
}

/** The glass of the radar with everything on it that never moves. */
function drawFace(pen: Pen, pixel: number, on: boolean): void {
  const glass = pen.createRadialGradient(0, 0, 0.05, 0, 0, 1);
  glass.addColorStop(0, on ? '#14586f' : '#0c3a4c');
  glass.addColorStop(0.7, on ? '#0a2f40' : '#07212e');
  glass.addColorStop(1, '#020a10');
  pen.fillStyle = glass;
  circle(pen, 0, 0, 1);
  pen.fill();

  const line = (from: number, to: number, turn: number) => {
    pen.moveTo(from * Math.sin(turn), from * Math.cos(turn));
    pen.lineTo(to * Math.sin(turn), to * Math.cos(turn));
  };
  const strokes = (strength: number, wide: number, draw: () => void) => {
    pen.strokeStyle = `rgb(127 212 244 / ${strength})`;
    pen.lineWidth = wide * pixel;
    pen.beginPath();
    draw();
    pen.stroke();
  };
  strokes(0.13, 0.7, () => [1, 2, 4, 5, 7, 8, 10, 11].forEach((hour) => line(WINDOW, 0.9, (hour * Math.PI) / 6)));
  strokes(0.28, 0.8, () => [0, 1, 2, 3].forEach((side) => line(0.17, 0.9, (side * Math.PI) / 2)));
  strokes(0.45, 0.8, () => Array.from({ length: 72 }, (_, i) => line(i % 6 === 0 ? 0.9 : 0.935, 0.97, (i * Math.PI) / 36)));
  for (const ring of [0.5 * WINDOW, 1.5 * WINDOW, 2.5 * WINDOW]) strokes(0.14, 0.7, () => pen.arc(0, 0, ring, 0, 2 * Math.PI));
  // The first of these is where the window ends.
  for (const ring of [WINDOW, 2 * WINDOW, 0.97]) strokes(0.5, 1.1, () => pen.arc(0, 0, ring, 0, 2 * Math.PI));

  // The rim shades the far side of the glass.
  const shade = pen.createRadialGradient(0, 0.12, 0.82, 0, 0, 1.02);
  shade.addColorStop(0, 'rgb(0 0 0 / 0)');
  shade.addColorStop(1, 'rgb(0 0 0 / 0.6)');
  pen.fillStyle = shade;
  circle(pen, 0, 0, 1);
  pen.fill();
}

/** A lamp above, seen in the glass. */
function drawGlare(pen: Pen): void {
  const glare = pen.createLinearGradient(-0.5, -0.9, -0.1, 0.1);
  glare.addColorStop(0, 'rgb(214 236 255 / 0.2)');
  glare.addColorStop(1, 'rgb(214 236 255 / 0.015)');
  pen.fillStyle = glare;
  pen.beginPath();
  pen.arc(0, 0, 0.95, 0.94 * Math.PI, 1.72 * Math.PI);
  pen.quadraticCurveTo(-0.1, -0.3, 0.95 * Math.cos(0.94 * Math.PI), 0.95 * Math.sin(0.94 * Math.PI));
  pen.fill();
}

/** The face as it was last drawn: it is kept, because only the dots on it move. */
const face = { drawn: '', picture: null as HTMLCanvasElement | null };

function faceFor(canvas: HTMLCanvasElement, pen: Pen, pixel: number, on: boolean): HTMLCanvasElement {
  const wanted = `${canvas.width} ${canvas.height} ${on}`;
  const picture = (face.picture ??= document.createElement('canvas'));
  if (face.drawn === wanted) return picture;
  [picture.width, picture.height] = [canvas.width, canvas.height];
  const own = picture.getContext('2d')!;
  own.setTransform(pen.getTransform());
  drawFace(own, pixel, on);
  face.drawn = wanted;
  return picture;
}

/** Draws the disc with the ship in the middle, and a line to where it should go. */
export function drawRadar(canvas: HTMLCanvasElement, { course, others }: RadarPicture): void {
  const scale = Math.min(3, window.devicePixelRatio * 1.5);
  const [width, height] = [canvas.clientWidth, canvas.clientHeight];
  if (width === 0) return;
  if (canvas.width !== Math.round(width * scale)) [canvas.width, canvas.height] = [Math.round(width * scale), Math.round(height * scale)];
  const pen = canvas.getContext('2d')!;
  // From here on, the disc goes from -1 to 1 both ways.
  const radius = width / 2 - 1;
  pen.setTransform(radius * scale, 0, 0, radius * FLATTENED * scale, canvas.width / 2, canvas.height / 2);
  pen.clearRect(-2, -2, 4, 4);
  const on = offCourse(course) < ON_COURSE;
  const pixel = 1 / radius;
  const picture = faceFor(canvas, pen, pixel, on);
  pen.save();
  pen.resetTransform();
  pen.drawImage(picture, 0, 0);
  pen.restore();

  for (const { x, y, color, size = 2 } of others) {
    pen.fillStyle = color;
    circle(pen, x * 0.92, -y * 0.92, size * pixel);
    pen.fill();
  }

  const [x, y] = [course.x * 0.88, -course.y * 0.88];
  pen.strokeStyle = pen.fillStyle = '#ffb35c';
  if (!on) {
    pen.lineWidth = 2 * pixel;
    pen.setLineDash([5 * pixel, 4 * pixel]);
    pen.beginPath();
    pen.moveTo(0, 0);
    pen.lineTo(x, y);
    pen.stroke();
    pen.setLineDash([]);
  }
  circle(pen, x, y, 5 * pixel);
  pen.fill();
  pen.lineWidth = 1.6 * pixel;
  circle(pen, x, y, 9 * pixel);
  pen.stroke();

  // The ship itself.
  pen.fillStyle = '#d9f3ff';
  pen.beginPath();
  for (const [right, down] of [[0, -8], [6, 7], [0, 3], [-6, 7]] as const) pen.lineTo(right * pixel, down * pixel);
  pen.closePath();
  pen.fill();
  drawGlare(pen);
}
