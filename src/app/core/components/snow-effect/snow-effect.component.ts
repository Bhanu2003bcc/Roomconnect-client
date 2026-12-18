import {
  AfterViewInit,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  ViewChild,
  inject
} from '@angular/core';

interface Snowflake {
  x: number;
  y: number;
  radius: number;
  alpha: number;
  speedY: number;
  swayAmp: number;
  swaySpeed: number;
  swayPhase: number;
  vx: number;
  vy: number;
}

@Component({
  selector: 'app-snow-effect',
  standalone: true,
  template: `<canvas #snowCanvas class="snow-canvas" aria-hidden="true"></canvas>`,
  styles: [`
    .snow-canvas {
      position: fixed;
      inset: 0;
      width: 100vw;
      height: 100vh;
      pointer-events: none;
      z-index: 9999;
    }
  `]
})
export class SnowEffectComponent implements AfterViewInit, OnDestroy {
  @ViewChild('snowCanvas', { static: true })
  private readonly canvasRef!: ElementRef<HTMLCanvasElement>;

  private readonly ngZone = inject(NgZone);

  private ctx: CanvasRenderingContext2D | null = null;
  private flakes: Snowflake[] = [];
  private animationFrameId: number | null = null;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private lastTimestamp = 0;

  private mouseX = -9999;
  private mouseY = -9999;
  private mouseDx = 0;
  private mouseDy = 0;
  private lastMouseMoveAt = 0;
  private mouseActive = false;

  private readonly onResize = () => this.resizeCanvas();
  private readonly onMouseMove = (e: MouseEvent) => this.handleMouseMove(e);
  private readonly onMouseLeave = () => {
    this.mouseActive = false;
    this.mouseDx = 0;
    this.mouseDy = 0;
  };

  ngAfterViewInit(): void {
    if (typeof window === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const canvas = this.canvasRef.nativeElement;
    this.ctx = canvas.getContext('2d');
    if (!this.ctx) return;

    this.resizeCanvas();
    this.initFlakes();

    this.ngZone.runOutsideAngular(() => {
      window.addEventListener('resize', this.onResize, { passive: true });
      window.addEventListener('mousemove', this.onMouseMove, { passive: true });
      window.addEventListener('mouseleave', this.onMouseLeave, { passive: true });
      this.lastTimestamp = performance.now();
      this.animationFrameId = requestAnimationFrame((ts) => this.animate(ts));
    });
  }

  ngOnDestroy(): void {
    if (typeof window === 'undefined') return;
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
    }
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseleave', this.onMouseLeave);
  }

  private resizeCanvas(): void {
    const canvas = this.canvasRef.nativeElement;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    canvas.width = Math.floor(this.width * this.dpr);
    canvas.height = Math.floor(this.height * this.dpr);
    if (this.ctx) {
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }
  }

  private initFlakes(): void {
    const targetCount = Math.min(90, Math.max(40, Math.floor(this.width / 18)));
    this.flakes = Array.from({ length: targetCount }, () => this.createFlake(true));
  }

  private createFlake(randomY: boolean): Snowflake {
    return {
      x: Math.random() * this.width,
      y: randomY ? Math.random() * this.height : -10,
      radius: 0.8 + Math.random() * 1.6,
      alpha: 0.25 + Math.random() * 0.5,
      speedY: 0.35 + Math.random() * 0.85,
      swayAmp: 0.15 + Math.random() * 0.35,
      swaySpeed: 0.0008 + Math.random() * 0.0014,
      swayPhase: Math.random() * Math.PI * 2,
      vx: 0,
      vy: 0
    };
  }

  private handleMouseMove(e: MouseEvent): void {
    if (this.mouseActive) {
      this.mouseDx = Math.max(-24, Math.min(24, e.clientX - this.mouseX));
      this.mouseDy = Math.max(-24, Math.min(24, e.clientY - this.mouseY));
    } else {
      this.mouseDx = 0;
      this.mouseDy = 0;
    }
    this.mouseX = e.clientX;
    this.mouseY = e.clientY;
    this.mouseActive = true;
    this.lastMouseMoveAt = performance.now();
  }

  private animate(timestamp: number): void {
    if (!this.ctx) return;

    const dt = Math.min((timestamp - this.lastTimestamp) / 16.667, 2.5);
    this.lastTimestamp = timestamp;

    const isMoving = this.mouseActive && (timestamp - this.lastMouseMoveAt) < 120;
    const isLight = document.documentElement.classList.contains('light');
    const influenceRadius = 220;

    this.ctx.clearRect(0, 0, this.width, this.height);

    for (let i = 0; i < this.flakes.length; i++) {
      const f = this.flakes[i];

      if (this.mouseActive) {
        const dxToMouse = this.mouseX - f.x;
        const dyToMouse = this.mouseY - f.y;
        const dist = Math.hypot(dxToMouse, dyToMouse);

        if (dist < influenceRadius) {
          const falloff = 1 - dist / influenceRadius;
          if (isMoving) {
            f.vx += this.mouseDx * 0.065 * falloff;
            f.vy += this.mouseDy * 0.065 * falloff;
          }
          // Gentle attraction so nearby snow smoothly follows the cursor
          f.vx += dxToMouse * 0.0018 * falloff * dt;
          f.vy += dyToMouse * 0.0018 * falloff * dt;
        }
      }

      // Smooth velocity damping back to natural snowfall
      f.vx *= Math.pow(0.93, dt);
      f.vy *= Math.pow(0.93, dt);

      const sway = Math.sin(timestamp * f.swaySpeed + f.swayPhase) * f.swayAmp;
      f.x += (sway + f.vx) * dt;
      f.y += (f.speedY + f.vy) * dt;

      if (f.y > this.height + 10) {
        f.y = -10;
        f.x = Math.random() * this.width;
        f.vx = 0;
        f.vy = 0;
      } else if (f.y < -20) {
        f.y = this.height + 8;
      }

      if (f.x > this.width + 10) {
        f.x = -10;
      } else if (f.x < -10) {
        f.x = this.width + 10;
      }

      this.ctx.beginPath();
      this.ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
      this.ctx.fillStyle = isLight
        ? `rgba(79, 172, 254, ${(f.alpha * 0.75).toFixed(2)})`
        : `rgba(255, 255, 255, ${f.alpha.toFixed(2)})`;
      this.ctx.fill();
    }

    this.mouseDx *= 0.7;
    this.mouseDy *= 0.7;

    this.animationFrameId = requestAnimationFrame((ts) => this.animate(ts));
  }
}
