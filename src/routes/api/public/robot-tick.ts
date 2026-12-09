import { createFileRoute } from "@tanstack/react-router";

// Chamado pelo agendador do Supabase a cada 10 segundos.
// Público por necessidade, então só anda com o segredo interno guardado no banco.
export const Route = createFileRoute("/api/public/robot-tick")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = request.headers.get("x-worker-secret") ?? "";
        if (secret.length < 32 || secret.length > 128) {
          return Response.json({ error: "unauthorized" }, { status: 401 });
        }
        const { runTick } = await import("@/lib/robot/tick.server");
        const result = await runTick(secret);
        return Response.json(result.body, {
          status: result.status,
          headers: { "cache-control": "no-store" },
        });
      },
    },
  },
});
