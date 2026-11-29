// Gera o resumo do "Conte seu caso" com a IA da Lovable (sem limite de envios).
import { generateResponse, GatewayError, RateLimitError, PaymentRequiredError } from "@lovable.dev/ai-gateway";

export const AREAS = { trabalhista: "Trabalhista", previdenciario: "Previdenciário", outros: "Outros" } as const;
export type Area = keyof typeof AREAS;
export type Resposta = { ok: true; resumo: string } | { ok: false; erro: string };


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

export async function resumirRelato(area: Area, relato: string, ip: string): Promise<Resposta> {
  void ip; // sem limite de envios: qualquer pessoa pode enviar quantos relatos quiser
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
