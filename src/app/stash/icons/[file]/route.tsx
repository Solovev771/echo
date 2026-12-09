import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

const ICONS: Record<string, { size: number; inset: number }> = {
  "icon-192.png": { size: 192, inset: 0 },
  "icon-512.png": { size: 512, inset: 0 },
  "maskable-512.png": { size: 512, inset: 0.14 },
  "apple-180.png": { size: 180, inset: 0 },
};

export function generateStaticParams() {
  return Object.keys(ICONS).map((file) => ({ file }));
}

export async function GET(_request: Request, { params }: RouteContext<"/stash/icons/[file]">) {
  const { file } = await params;
  const icon = ICONS[file];
  if (!icon) return new Response("Not found", { status: 404 });
  const { size, inset } = icon;
  const mark = Math.round(size * (1 - inset * 2) * 0.62);
  const font = await readFile(join(process.cwd(), "assets/fonts/Onest-Bold.ttf"));

  // Full-bleed yellow Dock/PWA mark — black Onest «A» on warm gold (not dark void).
  const pad = Math.round(size * inset);
  const glyph = Math.round((size - pad * 2) * 0.58);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: pad,
          background:
            "radial-gradient(circle at 72% 18%, #ffcf5a 0%, #f5b83a 42%, #e89a1c 78%, #e07a14 100%)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#0b0b0b",
            fontSize: glyph || mark,
            fontFamily: "Onest",
            fontWeight: 700,
            letterSpacing: "-0.04em",
            lineHeight: 1,
          }}
        >
          A
        </div>
      </div>
    ),
    {
      width: size,
      height: size,
      fonts: [{ name: "Onest", data: font, weight: 700, style: "normal" }],
    },
  );
}
