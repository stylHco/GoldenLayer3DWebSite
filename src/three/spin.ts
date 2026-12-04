import * as THREE from 'three';

const Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), ID = new THREE.Quaternion();

/**
 * Free 360° rotation for a 3D object: drag left/right spins it around the vertical axis,
 * drag up/down tumbles it over the horizontal axis — both without limits, so you can look
 * at the back, the top and the underside. It keeps spinning with inertia after you let go.
 */
export class Spinner {
  q = new THREE.Quaternion();
  down = false;
  idle = 99;
  moved = false;
  private vx = 0; private vy = 0;          // rad/s around world Y / world X
  private lastX = 0; private lastY = 0; private lastT = 0;
  onStart?: () => void;
  onFirstDrag?: () => void;

  constructor(private el: HTMLElement, private speed = .011, private allowPitch = true) {
    el.addEventListener('pointerdown', e => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      this.down = true; this.lastX = e.clientX; this.lastY = e.clientY; this.lastT = performance.now();
      this.vx = this.vy = 0; this.idle = 0;
      el.classList.add('dragging');
      try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      this.onStart?.();
    });
    el.addEventListener('pointermove', e => {
      if (!this.down) return;
      const now = performance.now(), dt = Math.max(1, now - this.lastT) / 1000;
      const dx = e.clientX - this.lastX, dy = e.clientY - this.lastY;
      this.lastX = e.clientX; this.lastY = e.clientY; this.lastT = now;
      const ax = dx * this.speed, ay = this.allowPitch ? dy * this.speed : 0;
      this.rotate(ax, ay);
      this.vx = this.vx * .5 + (ax / dt) * .5; this.vy = this.vy * .5 + (ay / dt) * .5;
      this.idle = 0;
      if (!this.moved && Math.abs(dx) + Math.abs(dy) > 2) { this.moved = true; this.onFirstDrag?.(); }
    });
    const up = () => {
      if (!this.down) return;
      this.down = false; el.classList.remove('dragging');
      if (performance.now() - this.lastT > 80) this.vx = this.vy = 0;   // held still before letting go
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
  }

  /** a = around the vertical axis, b = around the horizontal axis (camera space) */
  rotate(a: number, b: number) {
    qa.setFromAxisAngle(Y, a); qb.setFromAxisAngle(X, b);
    this.q.premultiply(qa).premultiply(qb).normalize();
  }

  /** call once per frame; returns true while the object is moving by itself */
  update(dt: number) {
    if (this.down) return;
    this.idle += dt;
    if (Math.abs(this.vx) + Math.abs(this.vy) > .002) {
      this.rotate(this.vx * dt, this.vy * dt);
      const k = Math.exp(-2.2 * dt); this.vx *= k; this.vy *= k;
    } else { this.vx = this.vy = 0; }
  }

  /** glide back to the front view */
  home(dt: number, rate = 2) { this.q.slerp(ID, 1 - Math.exp(-rate * dt)); }
  reset() { this.q.identity(); this.vx = this.vy = 0; this.idle = 99; }
  get spinning() { return this.down || Math.abs(this.vx) + Math.abs(this.vy) > .002; }
}
