"use client";

import React, { useEffect, useRef } from "react";

interface AudioVisualizerProps {
  isPlaying: boolean;
  bars?: number;
  height?: number;
  className?: string;
}

export function AudioVisualizer({
  isPlaying,
  bars = 36,
  height = 56,
  className = "",
}: AudioVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId = 0;
    const phases = Array.from({ length: bars }, (_, i) => i * 0.45);
    const levels = Array.from({ length: bars }, () => 0.2);

    const draw = (time: number) => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      if (canvas.width !== Math.floor(rect.width * dpr) || canvas.height !== Math.floor(height * dpr)) {
        canvas.width = Math.max(1, Math.floor(rect.width * dpr));
        canvas.height = Math.max(1, Math.floor(height * dpr));
      }

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const barGap = 4 * dpr;
      const barWidth = Math.max(2 * dpr, (canvas.width - barGap * (bars - 1)) / bars);

      const gradient = ctx.createLinearGradient(0, canvas.height, canvas.width, 0);
      gradient.addColorStop(0, "#ff6b2b");
      gradient.addColorStop(0.5, "#f59e0b");
      gradient.addColorStop(1, "#fde68a");
      ctx.fillStyle = gradient;

      const t = time * 0.004;
      for (let i = 0; i < bars; i++) {
        const target = isPlaying
          ? 0.25 +
            0.45 * Math.abs(Math.sin(t + phases[i])) +
            0.25 * Math.abs(Math.cos(t * 1.6 - i * 0.25))
          : 0.14 + 0.06 * Math.sin(t * 0.4 + phases[i]);

        levels[i] += (target - levels[i]) * 0.18;
        const barHeight = Math.max(4 * dpr, levels[i] * canvas.height);
        const x = i * (barWidth + barGap);
        const y = (canvas.height - barHeight) / 2;

        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, barWidth / 2);
        ctx.fill();
      }

      animId = requestAnimationFrame(draw);
    };

    animId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animId);
  }, [bars, height, isPlaying]);

  return (
    <canvas
      ref={canvasRef}
      style={{ height: `${height}px` }}
      className={`w-full block ${className}`}
      aria-hidden="true"
    />
  );
}
