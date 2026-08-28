import { Type } from "@google/genai";
import { NextResponse } from "next/server";
import { generate } from "@/lib/gemini";
import options from "@/data/options.json";

/**
 * Natural language -> the five fields the connection checker needs.
 *
 * Structured output is safe here precisely because there's no search tool to
 * suppress — the model is parsing the sentence in front of it, not retrieving
 * facts. Everything it returns is then validated against the real option lists,
 * so a hallucinated airport code can't reach the risk engine.
 */
export const maxDuration = 30;

interface Opt {
  airports: { code: string; city: string }[];
  carriers: { code: string; name: string }[];
  carriersByAirport: Record<string, string[]>;
  hoursByAirportCarrier: Record<string, number[]>;
}
const OPT = options as Opt;

const schema = {
  type: Type.OBJECT,
  properties: {
    origin: { type: Type.STRING, description: "3-letter IATA code the inbound flight departs from" },
    connectionAirport: { type: Type.STRING, description: "3-letter IATA code where they change planes" },
    carrier: { type: Type.STRING, description: "2-character airline code, e.g. UA, AA, DL. Empty if unstated." },
    hour: { type: Type.NUMBER, description: "Departure hour 0-23 in 24h time. -1 if unstated." },
    connectionMinutes: { type: Type.NUMBER, description: "Layover length in minutes. -1 if unstated." },
    season: { type: Type.STRING, description: "One of win, spr, sum, fal. Empty if no time of year is given." },
  },
  required: ["origin", "connectionAirport", "carrier", "hour", "connectionMinutes", "season"],
};

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "GEMINI_API_KEY is not set." }, { status: 500 });

  try {
    const { query } = await request.json();
    if (!query || typeof query !== "string") {
      return NextResponse.json({ error: "Say something like 'DCA to Denver via Chicago, 50 min layover'." }, { status: 400 });
    }

    const { text } = await generate({
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `Extract flight connection details from this sentence: "${query.slice(0, 300)}"

Map city names to their main airport (Chicago -> ORD, New York -> JFK, Washington -> DCA,
Dallas -> DFW, Houston -> IAH, Denver -> DEN). Map airline names to codes (United -> UA,
American -> AA, Delta -> DL, Southwest -> WN, JetBlue -> B6, Alaska -> AS, Spirit -> NK,
Frontier -> F9). Map times: morning -> 8, midday -> 12, afternoon -> 15, evening -> 18,
night -> 21. Map months/seasons: Dec/Jan/Feb -> win, Mar/Apr/May -> spr, Jun/Jul/Aug -> sum,
Sep/Oct/Nov -> fal.

Use -1 or empty string for anything the sentence doesn't state. Never guess.`,
            },
          ],
        },
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: schema,
        thinkingConfig: { thinkingBudget: 0 },
      },
    });

    const raw = JSON.parse(text || "{}");

    // Validate against reality — the model can suggest, it can't invent.
    const airportCodes = new Set(OPT.airports.map((a) => a.code));
    const origin = airportCodes.has(raw.origin) ? raw.origin : "";
    const connectionAirport = airportCodes.has(raw.connectionAirport) ? raw.connectionAirport : "";

    const validCarriers = new Set(OPT.carriersByAirport[origin] ?? []);
    const carrier = validCarriers.has(raw.carrier) ? raw.carrier : "";

    const hours = OPT.hoursByAirportCarrier[`${origin}|${carrier}`] ?? [];
    const wantedHour = Number(raw.hour);
    const hour =
      hours.length && wantedHour >= 0
        ? hours.reduce((a, b) => (Math.abs(b - wantedHour) < Math.abs(a - wantedHour) ? b : a), hours[0])
        : null;

    const mins = Number(raw.connectionMinutes);
    const connectionMinutes = mins >= 20 && mins <= 240 ? Math.round(mins / 5) * 5 : null;

    const season = ["win", "spr", "sum", "fal"].includes(raw.season) ? raw.season : null;

    const unresolved: string[] = [];
    if (!origin) unresolved.push("departure airport");
    if (!connectionAirport) unresolved.push("connection airport");
    if (!carrier) unresolved.push("airline");
    if (hour === null) unresolved.push("departure time");
    if (connectionMinutes === null) unresolved.push("layover length");

    return NextResponse.json({
      origin, connectionAirport, carrier, hour, connectionMinutes, season, unresolved,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Couldn't understand that.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
