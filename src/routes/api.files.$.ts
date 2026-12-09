import { createFileRoute } from "@tanstack/react-router";
import { getPrivateFileResponse } from "@/lib/private-files";

export const Route = createFileRoute("/api/files/$")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const encodedPath = new URL(request.url).pathname.slice("/api/files/".length);
          const [bucketName, ...encodedSegments] = encodedPath.split("/");
          if (
            (bucketName !== "Trades" && bucketName !== "kyc-documents") ||
            encodedSegments.length === 0
          ) {
            return new Response("Not found", { status: 404 });
          }

          let segments: string[];
          try {
            segments = encodedSegments.map((segment) => decodeURIComponent(segment));
          } catch {
            return new Response("Not found", { status: 404 });
          }
          if (segments.some((segment) => segment.includes("/"))) {
            return new Response("Not found", { status: 404 });
          }

          return await getPrivateFileResponse(request, bucketName, segments.join("/"));
        } catch (error) {
          console.error("[private files] request failed", error);
          return new Response("Unable to load private file", {
            status: 500,
            headers: { "Cache-Control": "no-store" },
          });
        }
      },
    },
  },
});
