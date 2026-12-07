"use client";

export interface AlbumAura {
  primary: string;
  secondary: string;
  accent: string;
}

function hashToHue(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) % 360;
  }
  return h;
}

export function fallbackAuraFromSeed(seed: string): AlbumAura {
  const hue = hashToHue(seed || "VibeFlow");
  return {
    primary: `hsla(${hue}, 78%, 52%, 0.34)`,
    secondary: `hsla(${(hue + 52) % 360}, 75%, 48%, 0.26)`,
    accent: `hsl(${hue}, 82%, 62%)`,
  };
}

/**
 * Samples dominant color from artwork via canvas, falling back cleanly to a
 * deterministic palette if the remote image host omits CORS headers.
 */
export async function extractAlbumAura(
  imageUrl?: string,
  fallbackSeed = "VibeFlow"
): Promise<AlbumAura> {
  const fallback = fallbackAuraFromSeed(fallbackSeed);
  if (typeof window === "undefined" || !imageUrl) return fallback;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    const timer = setTimeout(() => resolve(fallback), 1600);

    img.onload = () => {
      clearTimeout(timer);
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 24;
        canvas.height = 24;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(fallback);
          return;
        }
        ctx.drawImage(img, 0, 0, 24, 24);
        const pixels = ctx.getImageData(0, 0, 24, 24).data;
        let rSum = 0, gSum = 0, bSum = 0, count = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          const r = pixels[i];
          const g = pixels[i + 1];
          const b = pixels[i + 2];
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          // Prefer colorful pixels over dark/washed shadows
          if (max - min > 24 && max > 40) {
            rSum += r;
            gSum += g;
            bSum += b;
            count++;
          }
        }
        if (count < 4) {
          resolve(fallback);
          return;
        }
        const r = Math.round(rSum / count);
        const g = Math.round(gSum / count);
        const b = Math.round(bSum / count);
        resolve({
          primary: `rgba(${r}, ${g}, ${b}, 0.36)`,
          secondary: `rgba(${Math.min(255, b + 35)}, ${Math.max(40, r - 20)}, ${Math.min(255, g + 30)}, 0.24)`,
          accent: `rgb(${r}, ${g}, ${b})`,
        });
      } catch {
        resolve(fallback);
      }
    };

    img.onerror = () => {
      clearTimeout(timer);
      resolve(fallback);
    };

    img.src = imageUrl;
  });
}
