import type { MuzzleLight } from '@/domain/types';

/**
 * Maintains an offscreen decal canvas for persistent brass shells and blast scorches
 * plus transient muzzle lights and chromatic aberration flashes.
 */
export class VisualEffectsLayer {
  private readonly decalCanvas: HTMLCanvasElement;
  private readonly decalCtx: CanvasRenderingContext2D;
  readonly muzzleLights: MuzzleLight[] = [];
  chromaticFlash = 0;

  constructor(width: number, height: number) {
    this.decalCanvas = document.createElement('canvas');
    this.decalCanvas.width = width;
    this.decalCanvas.height = height;
    const ctx = this.decalCanvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to create decal offscreen canvas');
    }
    this.decalCtx = ctx;
  }

  resize(width: number, height: number): void {
    this.decalCanvas.width = width;
    this.decalCanvas.height = height;
  }

  clearDecals(): void {
    this.decalCtx.clearRect(0, 0, this.decalCanvas.width, this.decalCanvas.height);
  }

  fadeDecalsSlightly(): void {
    this.decalCtx.save();
    this.decalCtx.globalCompositeOperation = 'destination-out';
    this.decalCtx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    this.decalCtx.fillRect(0, 0, this.decalCanvas.width, this.decalCanvas.height);
    this.decalCtx.restore();
  }

  bakeScorch(x: number, y: number, radius: number, color: string): void {
    const c = this.decalCtx;
    c.save();
    const grad = c.createRadialGradient(x, y, 2, x, y, radius);
    grad.addColorStop(0, `${color}44`);
    grad.addColorStop(0.55, 'rgba(6, 7, 12, 0.35)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    c.fillStyle = grad;
    c.beginPath();
    c.arc(x, y, radius, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  bakeShell(x: number, y: number, rotation: number): void {
    const c = this.decalCtx;
    c.save();
    c.translate(x, y);
    c.rotate(rotation);
    c.fillStyle = 'rgba(218, 168, 68, 0.55)';
    c.fillRect(-4.5, -2.2, 9, 4.4);
    c.fillStyle = 'rgba(255, 224, 140, 0.4)';
    c.fillRect(-4.5, -2.2, 2.5, 4.4);
    c.restore();
  }

  addMuzzleLight(x: number, y: number, radius: number, color = '#ffbe55'): void {
    this.muzzleLights.push({
      x,
      y,
      radius,
      color,
      life: 0,
      maxLife: 0.16,
    });
  }

  punchChromatic(amount: number): void {
    this.chromaticFlash = Math.min(1, Math.max(this.chromaticFlash, amount));
  }

  step(realDt: number): void {
    this.chromaticFlash = Math.max(0, this.chromaticFlash - realDt * 6.5);
    for (let i = this.muzzleLights.length - 1; i >= 0; i--) {
      const m = this.muzzleLights[i];
      m.life += realDt;
      if (m.life >= m.maxLife) {
        this.muzzleLights.splice(i, 1);
      }
    }
  }

  drawDecals(target: CanvasRenderingContext2D): void {
    target.drawImage(this.decalCanvas, 0, 0);
  }

  drawMuzzleLights(target: CanvasRenderingContext2D): void {
    for (const light of this.muzzleLights) {
      const alpha = (1 - light.life / light.maxLife) * 0.3;
      const grad = target.createRadialGradient(
        light.x,
        light.y,
        4,
        light.x,
        light.y,
        light.radius
      );
      grad.addColorStop(0, light.color);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      target.save();
      target.globalCompositeOperation = 'lighter';
      target.globalAlpha = alpha;
      target.fillStyle = grad;
      target.beginPath();
      target.arc(light.x, light.y, light.radius, 0, Math.PI * 2);
      target.fill();
      target.restore();
    }
  }
}
