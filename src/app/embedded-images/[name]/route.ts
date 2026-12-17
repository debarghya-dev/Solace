import { EMBEDDED_IMAGES } from "@/lib/embedded-images";

// Pre-render every embedded photo at build time so they are served like static files.
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(EMBEDDED_IMAGES).map((name) => ({ name }));
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ name: string }> }
) {
  const { name } = await context.params;
  const image = EMBEDDED_IMAGES[name];

  if (!image) {
    return new Response("Not found", { status: 404 });
  }

  const bytes = Buffer.from(image.base64.replace(/\s+/g, ""), "base64");

  return new Response(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": image.contentType,
      "Content-Length": String(bytes.length),
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
