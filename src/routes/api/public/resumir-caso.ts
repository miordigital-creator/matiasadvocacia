// Endpoint público do "Conte seu caso". Também atende o site hospedado na KingHost (CORS).
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { resumirRelato } from "@/lib/triagem.server";

const ORIGEM_OK = /^https:\/\/(www\.)?lucasmatias\.adv\.br$|^https:\/\/[a-z0-9-]+\.lovable\.app$|^https:\/\/[a-z0-9-]+\.lovableproject\.com$|^http:\/\/localhost(:\d+)?$/;

const Entrada = z.object({
  area: z.enum(["trabalhista", "previdenciario", "outros"]).catch("outros"),
  relato: z.string().trim()
    .min(30, "Descreva sua situação com pelo menos 30 caracteres.")
    .max(3000, "Relato muito longo (máximo 3000 caracteres)."),
});

function cabecalhos(origin: string | null) {
  const h: Record<string, string> = {
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type",
    "Vary": "Origin",
    "Cache-Control": "no-store",
  };
  if (origin && ORIGEM_OK.test(origin)) h["Access-Control-Allow-Origin"] = origin;
  return h;
}

export const Route = createFileRoute("/api/public/resumir-caso")({
  server: {
    handlers: {
      OPTIONS: async ({ request }) => new Response(null, { status: 204, headers: cabecalhos(request.headers.get("origin")) }),
      POST: async ({ request }) => {
        const origin = request.headers.get("origin");
        const headers = cabecalhos(origin);
        if (origin && !ORIGEM_OK.test(origin)) {
          return Response.json({ ok: false, erro: "Origem não autorizada." }, { status: 403, headers });
        }
        const body = await request.json().catch(() => null);
        const parsed = Entrada.safeParse(body);
        if (!parsed.success) {
          const erro = parsed.error.issues[0]?.message ?? "Dados inválidos.";
          return Response.json({ ok: false, erro: erro === "Required" ? "Dados inválidos." : erro }, { status: 400, headers });
        }
        const ip = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "desconhecido";
        const r = await resumirRelato(parsed.data.area, parsed.data.relato, ip);
        return Response.json(r, { headers });
      },
    },
  },
});
