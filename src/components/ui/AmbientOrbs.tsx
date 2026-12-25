"use client";

import { useEffect, useRef } from "react";

interface GlassOrb {
  x: number;
  y: number;
  radius: number;
  opacity: number;
  speed: number;
  offset: number;
  color: "orange" | "amber" | "emerald" | "sky";
}

export function AmbientOrbs() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const orbsRef = useRef<GlassOrb[]>([]);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    const colors: GlassOrb["color"][] = ["orange", "amber", "emerald", "sky"];
    const rectInit = canvas.getBoundingClientRect();

    orbsRef.current = Array.from({ length: 20 }, () => ({
      x: Math.random() * (rectInit.width || 1200),
      y: Math.random() * (rectInit.height || 800),
      radius: Math.random() * 48 + 18,
      opacity: Math.random() * 0.14 + 0.08,
      speed: Math.random() * 0.14 + 0.04,
      offset: Math.random() * Math.PI * 2,
      color: colors[Math.floor(Math.random() * colors.length)],
    }));

    const colorMap: Record<GlassOrb["color"], { r: number; g: number; b: number }> = {
      orange: { r: 249, g: 115, b: 22 },
      amber: { r: 245, g: 158, b: 11 },
      emerald: { r: 16, g: 185, b: 129 },
      sky: { r: 14, g: 165, b: 233 },
    };

    let time = 0;
    const render = () => {
      const rect = canvas.getBoundingClientRect();
      ctx.clearRect(0, 0, rect.width, rect.height);
      time += 1;

      for (const orb of orbsRef.current) {
        const sway = Math.sin(time * 0.005 + orb.offset) * 0.35;
        const breathe = Math.sin(time * 0.012 + orb.offset) * 0.025;
        const pulse = Math.sin(time * 0.008 + orb.offset * 2) * 0.15;
        const alpha = Math.max(0, orb.opacity + breathe);
        const rPx = orb.radius * (1 + pulse * 0.08);

        orb.y -= orb.speed;
        orb.x += sway * 0.15;

        if (orb.y < -orb.radius * 2.5) {
          orb.y = rect.height + orb.radius * 2.5;
          orb.x = Math.random() * rect.width;
        }

        const { r, g, b } = colorMap[orb.color];

        const glow = ctx.createRadialGradient(
          orb.x,
          orb.y,
          rPx * 0.25,
          orb.x,
          orb.y,
          rPx * 2.6,
        );
        glow.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${alpha * 0.3})`);
        glow.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, ${alpha * 0.08})`);
        glow.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(orb.x, orb.y, rPx * 2.6, 0, Math.PI * 2);
        ctx.fill();

        const body = ctx.createRadialGradient(
          orb.x - rPx * 0.25,
          orb.y - rPx * 0.25,
          0,
          orb.x,
          orb.y,
          rPx,
        );
        body.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${alpha * 0.45})`);
        body.addColorStop(0.6, `rgba(${r}, ${g}, ${b}, ${alpha * 0.16})`);
        body.addColorStop(1, `rgba(${r}, ${g}, ${b}, ${alpha * 0.04})`);
        ctx.fillStyle = body;
        ctx.beginPath();
        ctx.arc(orb.x, orb.y, rPx, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.arc(orb.x, orb.y, rPx, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${alpha * 0.65})`;
        ctx.lineWidth = 1;
        ctx.stroke();

        const spec = ctx.createRadialGradient(
          orb.x - rPx * 0.3,
          orb.y - rPx * 0.35,
          0,
          orb.x - rPx * 0.3,
          orb.y - rPx * 0.35,
          rPx * 0.45,
        );
        spec.addColorStop(0, `rgba(255, 255, 255, ${Math.min(0.7, alpha * 3)})`);
        spec.addColorStop(1, "rgba(255, 255, 255, 0)");
        ctx.fillStyle = spec;
        ctx.beginPath();
        ctx.arc(orb.x - rPx * 0.3, orb.y - rPx * 0.35, rPx * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }

      rafRef.current = requestAnimationFrame(render);
    };

    render();

    return () => {
      window.removeEventListener("resize", resize);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <>
      <div className="fixed inset-0 z-0 bg-[#FAF8F5]" />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            "radial-gradient(ellipse at 18% 15%, rgba(249, 115, 22, 0.08) 0%, transparent 50%), " +
            "radial-gradient(ellipse at 82% 20%, rgba(14, 165, 233, 0.06) 0%, transparent 45%), " +
            "radial-gradient(ellipse at 50% 85%, rgba(16, 185, 129, 0.06) 0%, transparent 50%)",
        }}
      />
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 h-full w-full"
      />
    </>
  );
}
