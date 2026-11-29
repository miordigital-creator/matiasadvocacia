// Gera o resumo do "Conte seu caso" com a IA da Lovable e limita envios por visitante.
import { generateResponse, GatewayError, RateLimitError, PaymentRequiredError } from "@lovable.dev/ai-gateway";

export const AREAS = { trabalhista: "Trabalhista", previdenciario: "Previdenciário", outros: "Outros" } as const;
export type Area = keyof typeof AREAS;
export type Resposta = { ok: true; resumo: string } | { ok: false; erro: string };

const LIMITE_POR_HORA = 5;

const SYSTEM = `Você organiza relatos de potenciais clientes do escritório Lucas Matias Advocacia (Porto Alegre/RS, Direito do Trabalho e Previdenciário).
REGRAS: NUNCA dê aconselhamento jurídico, opinião sobre chances, valores, prazos ou estratégias. Apenas resuma o que a pessoa escreveu, de forma neutra e em português.
Responda em Markdown exatamente com estas seções:
### Resumo do relato
(3 a 6 frases fiéis ao relato)
### Área provável
(Trabalhista, Previdenciário ou Outros, com uma frase de justificativa baseada no relato)
### Informações úteis para o atendimento
(lista com "- " de documentos ou dados que a pessoa pode separar, sem orientar juridicamente)
### Como falar com o escritório
- WhatsApp: +55 51 99249-1957
- Atendimento presencial: Rua Dr. Flores, 323, sala 51, Porto Alegre/RS — segunda a sexta, 8h às 20h
Finalize com: "Este resumo não é aconselhamento jurídico."`;

async function hashIp(ip: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`matias:${ip}`));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** true quando o visitante já passou do limite. Falhas do banco não bloqueiam o visitante. */
async function excedeuLimite(ip: string) {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const ip_hash = await hashIp(ip);
    const desde = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count, error } = await supabaseAdmin
      .from("triagem_envios")
      .select("id", { count: "exact", head: true })
      .eq("ip_hash", ip_hash)
      .gte("created_at", desde);
    if (error) throw error;
    if ((count ?? 0) >= LIMITE_POR_HORA) return true;
    await supabaseAdmin.from("triagem_envios").insert({ ip_hash });
    return false;
  } catch (e) {
    console.error("triagem limite", e);
    return false;
  }
}

export async function resumirRelato(area: Area, relato: string, ip: string): Promise<Resposta> {
  if (await excedeuLimite(ip)) {
    return { ok: false, erro: "Você já enviou vários relatos na última hora. Fale conosco pelo WhatsApp." };
  }
  const falha = "Não foi possível organizar seu relato agora. Fale conosco pelo WhatsApp.";
  try {
    const r = await generateResponse({
      model: "openai/gpt-6-astra",
      instructions: SYSTEM,
      input: `Assunto escolhido: ${AREAS[area]}\n\nRelato:\n${relato}`,
      max_output_tokens: 1500,
    });
    const resumo = (r.output ?? [])
      .flatMap((item) => (item.type === "message" ? item.content : []))
      .map((c) => (c.type === "output_text" ? c.text : ""))
      .join("")
      .trim();
    return resumo ? { ok: true, resumo } : { ok: false, erro: falha };
  } catch (e) {
    if (e instanceof GatewayError) console.error("triagem IA", e.toJSON());
    else console.error("triagem IA", e);
    if (e instanceof RateLimitError) return { ok: false, erro: "Muitas solicitações no momento. Tente novamente em instantes." };
    if (e instanceof PaymentRequiredError) return { ok: false, erro: "Serviço indisponível no momento. Fale conosco pelo WhatsApp." };
    return { ok: false, erro: falha };
  }
}
