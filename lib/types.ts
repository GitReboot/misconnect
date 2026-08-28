/** One leg of an itinerary. */
export interface Leg {
  carrier: string;
  flightNumber: string;
  origin: string;
  dest: string;
  /** Scheduled departure, minutes past midnight local. */
  depMinutes: number;
  /** Scheduled arrival, minutes past midnight local. */
  arrMinutes: number;
}

export interface Itinerary {
  id: string;
  fare: number;
  legs: Leg[];
}

/** A layover between two legs, with the risk of missing it. */
export interface ConnectionRisk {
  airport: string;
  /** Scheduled gap between inbound arrival and outbound departure. */
  connectionMinutes: number;
  /** Published minimum connection time at this airport. */
  mct: number;
  /** connectionMinutes - mct. Negative means the connection is illegal on paper. */
  slack: number;
  /** P(inbound arrives late enough to burn the slack, net of outbound lateness). */
  pMisconnect: number;
  /** P(the inbound leg is cancelled or diverted outright). */
  pInboundCancelled: number;
  /** P(the connecting flight is cancelled — strands you regardless of the inbound). */
  pOutboundCancelled: number;
  /** The pieces behind the headline number, so the UI can show its working. */
  breakdown: {
    /** Inbound: how often it arrives 15+ / 30+ / 60+ minutes late. */
    inboundLate15: number;
    inboundLate30: number;
    inboundLate60: number;
    /** Outbound: how often it departs 15+ late, which buys you time. */
    outboundLate15: number;
    /** Ignoring the outbound entirely — what a naive model would report. */
    pMisconnectNaive: number;
    outboundSamples: number;
  };
  /** How the delay distribution was found — narrower is better. */
  basis: "seasonal" | "cell" | "airportCarrier" | "airport" | "none";
  /** Sample count behind the estimate. */
  samples: number;
  /** Always true — no public dataset carries real MCTs. See scripts/build_airports.py. */
  mctApprox: boolean;
  /** Set when the user supplied their own MCT for this connection. */
  mctOverridden?: boolean;
}

export interface RiskAssessment {
  itineraryId: string;
  fare: number;
  connections: ConnectionRisk[];
  /** P(at least one thing goes wrong across the whole itinerary). */
  pDisruption: number;
  /** fare + pDisruption * costOfDisruption. */
  expectedCost: number;
  /** expectedCost - fare. What the risk is worth in dollars. */
  riskPremium: number;
}

/** Dec-Feb, Mar-May, Jun-Aug, Sep-Nov. */
export type Season = "win" | "spr" | "sum" | "fal";

/** Aggregate record layout: [nCompleted, nCancelled, nDiverted, ...histogram bins]. */
export type DelayRecord = number[];

export interface DelayAggregate {
  meta: {
    source: string;
    months: string[];
    rows: number;
    minSamples: { seasonal: number; cell: number; airportCarrier: number; airport: number };
    seasons: Record<Season, string>;
  };
  /** Upper edges of the histogram bins, in minutes. */
  edges: number[];
  seasonal: Record<string, DelayRecord>;
  cells: Record<string, DelayRecord>;
  airportCarrier: Record<string, DelayRecord>;
  airport: Record<string, DelayRecord>;
}

export interface Airport {
  city: string;
  state: string;
  mct: number;
  /** Always true: every MCT here is an approximation, not a sourced figure. */
  mctApprox: boolean;
  /** "typical" = hand-entered for this airport, "default" = flat 35-minute fallback. */
  mctSource: "typical" | "default";
  flights: number;
}

export type Airports = Record<string, Airport>;
