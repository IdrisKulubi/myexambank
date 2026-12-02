import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { SITE_URL } from "@/lib/site";

/** Social share card used by every page that doesn't set its own (link previews on WhatsApp, X, etc.). */
export const alt = "MyExamHub: every Strathmore past paper, searchable";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpengraphImage() {
  const icon = await readFile(join(process.cwd(), "public/icon-512.png"));
  const iconSrc = `data:image/png;base64,${icon.toString("base64")}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 80,
          background: "linear-gradient(135deg, #ffffff 0%, #E7F3FC 100%)",
          color: "#040218",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={iconSrc} width={96} height={96} alt="" />
          <div style={{ fontSize: 48, fontWeight: 700 }}>MyExamHub</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.05, letterSpacing: -2 }}>
            Every Strathmore past paper, searchable
          </div>
          <div style={{ fontSize: 34, color: "#475467" }}>
            Past exams and CATs by course code or name. Free for students.
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 30, color: "#0D87E1", fontWeight: 600 }}>
          {new URL(SITE_URL).host.replace(/^www\./, "")}
        </div>
      </div>
    ),
    size,
  );
}
