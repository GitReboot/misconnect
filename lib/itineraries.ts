import type { Itinerary } from "./types";

/**
 * Hardcoded candidates rather than a live search API.
 *
 * Amadeus, Duffel and Skyscanner all mean OAuth plus sandbox data that isn't real
 * anyway, for the least interesting part of the app. The novel part is the risk
 * scoring, and that runs on real BTS history regardless of where the fares came
 * from. Fares are representative, not live.
 */
const hm = (h: number, m: number) => h * 60 + m;

export const ITINERARIES: Itinerary[] = [
  {
    id: "nonstop",
    fare: 412,
    legs: [
      {
        carrier: "UA",
        flightNumber: "1287",
        origin: "DCA",
        dest: "DEN",
        depMinutes: hm(8, 5),
        arrMinutes: hm(10, 15),
      },
    ],
  },
  {
    id: "ord-tight",
    fare: 189,
    legs: [
      {
        carrier: "UA",
        flightNumber: "612",
        origin: "DCA",
        dest: "ORD",
        depMinutes: hm(17, 40),
        arrMinutes: hm(18, 55),
      },
      {
        carrier: "UA",
        flightNumber: "455",
        origin: "ORD",
        dest: "DEN",
        depMinutes: hm(19, 45),
        arrMinutes: hm(21, 10),
      },
    ],
  },
  {
    id: "clt-comfortable",
    fare: 258,
    legs: [
      {
        carrier: "AA",
        flightNumber: "2043",
        origin: "DCA",
        dest: "CLT",
        depMinutes: hm(7, 30),
        arrMinutes: hm(9, 0),
      },
      {
        carrier: "AA",
        flightNumber: "1176",
        origin: "CLT",
        dest: "DEN",
        depMinutes: hm(10, 50),
        arrMinutes: hm(12, 40),
      },
    ],
  },
  {
    id: "atl-evening",
    fare: 231,
    legs: [
      {
        carrier: "DL",
        flightNumber: "902",
        origin: "DCA",
        dest: "ATL",
        depMinutes: hm(18, 20),
        arrMinutes: hm(20, 15),
      },
      {
        carrier: "DL",
        flightNumber: "1455",
        origin: "ATL",
        dest: "DEN",
        depMinutes: hm(21, 5),
        arrMinutes: hm(22, 40),
      },
    ],
  },
];

export const ROUTE = { origin: "DCA", dest: "DEN" };
