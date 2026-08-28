import { NextResponse } from "next/server";
import { generate, parseLoose } from "@/lib/gemini";
import rights from "@/data/rights.json";

/**
 * Drafts a claim letter. The model writes prose; it does NOT decide what you're
 * owed.
 *
 * The entitlement text and citation come from data/rights.json (hand-curated) and
 * are passed in as fixed quotes the model must not alter. Left to its own
 * knowledge it will assert withdrawn DOT compensation tiers as current law — so
 * the legal content is supplied, and only the wording is generated.
 */
export const maxDuration = 60;

interface Entitlement {
  trigger: string;
  entitlement: string;
  citation: string;
}
interface Jurisdiction {
  id: string;
  label: string;
  entitlements: Entitlement[];
}
const JURISDICTIONS = (rights as { jurisdictions: Jurisdiction[] }).jurisdictions;

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "GEMINI_API_KEY is not set." }, { status: 500 });

  try {
    const body = await request.json();
    const jurisdictionId = String(body.jurisdiction ?? "us");
    const entitlementIndex = Number(body.entitlementIndex ?? 0);

    const j = JURISDICTIONS.find((x) => x.id === jurisdictionId);
    if (!j) return NextResponse.json({ error: "Unknown jurisdiction." }, { status: 400 });
    const e = j.entitlements[entitlementIndex];
    if (!e) return NextResponse.json({ error: "Unknown entitlement." }, { status: 400 });

    const facts = {
      airline: String(body.airline ?? "").slice(0, 80),
      flightNumber: String(body.flightNumber ?? "").slice(0, 20),
      date: String(body.date ?? "").slice(0, 40),
      route: String(body.route ?? "").slice(0, 80),
      whatHappened: String(body.whatHappened ?? "").slice(0, 600),
      bookingRef: String(body.bookingRef ?? "").slice(0, 20),
      name: String(body.name ?? "").slice(0, 80),
    };

    const prompt = `Draft a short, firm, polite claim letter to an airline.

THE PASSENGER'S SITUATION
  Airline: ${facts.airline || "(not given)"}
  Flight: ${facts.flightNumber || "(not given)"} on ${facts.date || "(date not given)"}
  Route: ${facts.route || "(not given)"}
  Booking reference: ${facts.bookingRef || "(not given)"}
  Passenger name: ${facts.name || "(not given)"}
  What happened: ${facts.whatHappened || "(not described)"}

THE LEGAL BASIS — use this and ONLY this. Do not add, expand, or infer any other
entitlement, sum, deadline or regulation. If a figure isn't quoted here, don't state one.
  Jurisdiction: ${j.label}
  Applies when: ${e.trigger}
  Entitlement: ${e.entitlement}
  Citation: ${e.citation}

RULES
- Cite the regulation by the name given above, exactly.
- State plainly what is being claimed and why the situation meets the trigger.
- Do not invent compensation amounts. Only use figures that appear in the entitlement text.
- If a detail is missing, write a clearly marked placeholder in square brackets such as
  [booking reference] rather than guessing.
- 150-220 words. No pleasantries beyond one opening and one closing line.
- Plain text, no markdown.

Return ONLY a JSON object: {"subject": "...", "body": "..."}`;

    const { text, model } = await generate({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: { thinkingConfig: { thinkingBudget: 0 } },
    });

    const parsed = parseLoose(text);
    if (!parsed) {
      return NextResponse.json({ error: "Could not draft the letter." }, { status: 502 });
    }
    void model;

    return NextResponse.json({
      subject: String(parsed.subject ?? "").slice(0, 200),
      body: String(parsed.body ?? ""),
      citation: e.citation,
      jurisdiction: j.label,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to draft the letter.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
