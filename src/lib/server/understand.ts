import type { SearchRequest, Understanding } from "@/lib/contract";
import type { Llm, LlmContent } from "./llm";
import { dedupe } from "./text";

interface RawUnderstanding {
  name?: string | null;
  brand?: string | null;
  category?: string | null;
  variants?: string[];
  visualDescription?: string;
  isVideoHunt?: boolean;
  keyPhrases?: string[];
}

const SCHEMA = {
  type: "object",
  properties: {
    name: {
      type: ["string", "null"],
      description: "Common name of the specific product, dish, gadget or place, e.g. 'Stanley Quencher'. Null if the input names or shows no specific thing.",
    },
    brand: { type: ["string", "null"], description: "Brand or maker, null if unknown or not applicable." },
    category: { type: ["string", "null"], description: "Short category, e.g. 'insulated tumbler'." },
    variants: {
      type: "array",
      items: { type: "string" },
      description:
        "4 to 8 phrases people say or write when they mean exactly this thing: the name, common short names, and likely speech-to-text misspellings (e.g. 'Stanley Quencher', 'Stanley cup', 'Stanley tumbler', 'Stanly cup'). Each phrase must be specific enough to search on its own; never a generic word like 'cup'. Empty when name is null.",
    },
    visualDescription: {
      type: "string",
      description: "What a video frame showing this looks like, for visual search. Plain and short, at most 12 words: the subject, what it does, and to what, e.g. 'a cat knocking a glass off a table'. No extra detail the input does not give.",
    },
    isVideoHunt: {
      type: "boolean",
      description: "True when the person describes a scene or one specific video they remember, rather than naming a thing.",
    },
    keyPhrases: {
      type: "array",
      items: { type: "string" },
      description: "2 to 5 short exact phrases (2-4 words) likely spoken or written in that video, most distinctive first, e.g. \"knock over a glass\". Never a single word. Use only words from the input or direct synonyms.",
    },
  },
  required: ["name", "brand", "category", "variants", "visualDescription", "isVideoHunt", "keyPhrases"],
};

const SYSTEM =
  "You help find social videos. Someone saw a product, dish, gadget or place, in real life or in a reel, and gives a photo or a few words. Work out what it is so it can be searched. Only state what the input supports: do not guess a brand you cannot see or read.";

export function finalizeUnderstanding(raw: RawUnderstanding, input: "image" | "text", fallbackText: string): Understanding {
  const name = raw.name?.trim() || null;
  const variants = name ? dedupe([name, ...(raw.variants ?? [])]).filter((v) => v.length >= 3).slice(0, 8) : [];
  return {
    input,
    name,
    brand: raw.brand?.trim() || null,
    category: raw.category?.trim() || null,
    variants,
    visualDescription: raw.visualDescription?.trim() || fallbackText,
    isVideoHunt: name ? Boolean(raw.isVideoHunt) : true,
    keyPhrases: dedupe(raw.keyPhrases ?? []).filter((p) => p.trim().split(/\s+/).length >= 2).slice(0, 5),
  };
}

export async function understandInput(req: SearchRequest, llm: Llm): Promise<Understanding> {
  const override = req.nameOverride?.trim();
  const text = req.text?.trim() ?? "";
  const hasImage = Boolean(req.imageBase64);
  const content: LlmContent[] = [];
  if (hasImage) {
    content.push({ type: "image", mediaType: req.imageMediaType ?? "image/jpeg", base64: req.imageBase64! });
  }
  const lines: string[] = [];
  if (hasImage) lines.push("The photo or screenshot is attached.");
  if (text) lines.push(`What they typed: "${text}"`);
  if (override) lines.push(`They corrected the name of the thing to: "${override}". Use exactly that as the name.`);
  content.push({ type: "text", text: lines.join("\n") });

  const raw = await llm.json<RawUnderstanding>({
    tier: "fast",
    system: SYSTEM,
    content,
    toolName: "describe_input",
    toolDescription: "Record what the person saw.",
    schema: SCHEMA,
    maxTokens: 800,
  });
  const understanding = finalizeUnderstanding(
    override ? { ...raw, name: override, isVideoHunt: false } : raw,
    hasImage ? "image" : "text",
    override || text,
  );
  return understanding;
}
