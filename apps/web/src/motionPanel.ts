import { onLanguage, say } from './language';
import type { Movement } from './movements';
import type { Flow } from './placeholder/gardenScene';

/** Says how fast things move here, explains why for whoever asks, and stops them. It is only there where something moves. */
export class MotionPanel {
  private readonly flow: Pick<Flow, 'playing'>;
  private readonly root = document.querySelector<HTMLElement>('#motion')!;
  private readonly play = document.querySelector<HTMLButtonElement>('#motion-play')!;
  private readonly more = document.querySelector<HTMLButtonElement>('#motion-more')!;
  private readonly pace = document.querySelector<HTMLElement>('#motion-pace')!;
  private readonly text = document.querySelector<HTMLElement>('#motion-text')!;
  private movement: Movement | null = null;
  private playing: boolean | null = null;

  constructor(flow: Pick<Flow, 'playing'>) {
    this.flow = flow;
    // Who asked for less motion can still start it.
    flow.playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.play.addEventListener('click', this.toggle);
    this.more.addEventListener('click', () => {
      this.text.hidden = !this.text.hidden;
      this.more.setAttribute('aria-expanded', String(!this.text.hidden));
    });
    onLanguage(() => this.write());
    this.write();
  }

  readonly toggle = (): void => {
    this.flow.playing = !this.flow.playing;
    this.write();
  };

  /** What moves in the view, or nothing. */
  show(movement: Movement | null): void {
    if (movement === this.movement && this.flow.playing === this.playing) return;
    this.movement = movement;
    this.root.hidden = !movement;
    this.write();
  }

  private write(): void {
    const playing = (this.playing = this.flow.playing);
    this.root.classList.toggle('still', !playing);
    this.play.setAttribute('aria-label', say(playing ? 'Stop the motion' : 'Let it move'));
    this.play.title = say(playing ? 'Stop the motion (M)' : 'Let it move (M)');
    if (!this.movement) return;
    this.pace.textContent = say(this.movement.pace);
    this.text.textContent = say(this.movement.text);
  }
}
