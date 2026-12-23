/** Everything that can be added, ordered or booked, with its price. */

export const TAX_PER_GUEST_NIGHT = 4.5;
export const CHECK_IN = "15:00";
export const CHECK_OUT = "12:00";

export type Per = "guest-night" | "guest" | "stay";
export const EXTRAS: { id: string; name: string; note: string; price: number; per: Per }[] = [
  { id: "breakfast", name: "Breakfast at Ember", note: "For each guest, each morning", price: 38, per: "guest-night" },
  { id: "car", name: "Airport car, both ways", note: "One car for the whole party", price: 180, per: "stay" },
  { id: "treatment", name: "Massage at Stillwater", note: "60 minutes for each guest", price: 165, per: "guest" },
  { id: "late", name: "Keep the room until 18:00", note: "Instead of leaving at noon", price: 90, per: "stay" },
];

export const ROOM_SERVICE: { id: string; name: string; note: string; price: number }[] = [
  { id: "eggs", name: "Eggs on sourdough", note: "Until 11:30", price: 19 },
  { id: "club", name: "Club sandwich", note: "All day", price: 24 },
  { id: "soup", name: "Roast tomato soup", note: "With grilled bread", price: 16 },
  { id: "burger", name: "Grill burger", note: "Aged cheddar, pickles, fries", price: 29 },
  { id: "salad", name: "Market salad", note: "Whatever came in today", price: 21 },
  { id: "cheese", name: "Cheese and quince", note: "Three cheeses, seeded crackers", price: 23 },
  { id: "tea", name: "Pot of tea", note: "Or fresh mint", price: 9 },
  { id: "wine", name: "Glass of red", note: "Chosen by the cellar", price: 17 },
];

export const HELP: { id: string; name: string }[] = [
  { id: "towels", name: "Fresh towels" },
  { id: "clean", name: "Clean my room" },
  { id: "pillows", name: "Extra pillows" },
  { id: "luggage", name: "Collect my luggage" },
  { id: "car", name: "Bring my car round" },
  { id: "wake", name: "Wake me at 07:00" },
];

export interface Bookable {
  id: "ember" | "afterglow" | "stillwater";
  title: string;
  what: string;
  /** Tables or treatment rooms that can be used at the same time. */
  capacity: number;
  slots: string[];
  options?: { id: string; name: string; price: number }[];
}

export const BOOKABLE: Record<Bookable["id"], Bookable> = {
  ember: {
    id: "ember",
    title: "Ember Kitchen",
    what: "table",
    capacity: 9,
    slots: ["12:00", "12:45", "13:30", "18:00", "18:45", "19:30", "20:15", "21:00", "21:45"],
  },
  afterglow: {
    id: "afterglow",
    title: "Afterglow Bar",
    what: "table",
    capacity: 7,
    slots: ["16:30", "17:30", "18:30", "19:30", "20:30", "21:30", "22:30"],
  },
  stillwater: {
    id: "stillwater",
    title: "Stillwater Spa",
    what: "treatment",
    capacity: 6,
    slots: ["09:00", "10:30", "12:00", "13:30", "15:00", "16:30", "18:00", "19:30"],
    options: [
      { id: "deep", name: "Deep tissue massage, 60 minutes", price: 165 },
      { id: "long", name: "Warm oil massage, 90 minutes", price: 230 },
      { id: "salt", name: "Salt scrub and steam, 45 minutes", price: 130 },
      { id: "face", name: "Facial, 60 minutes", price: 150 },
    ],
  },
};

export const EVENTS: { id: string; name: string; where: string; seats: string; note: string; photo: [string, number] }[] = [
  {
    id: "table",
    name: "The cellar table",
    where: "Ember, level 1",
    seats: "Up to 14 seated",
    note: "A private dinner beside the wine wall, with a menu written for the evening.",
    photo: ["restaurant", 2],
  },
  {
    id: "roof",
    name: "The whole roof",
    where: "Afterglow, rooftop",
    seats: "Up to 150 standing",
    note: "The bar, the terrace and the sunset, closed to everyone but your guests.",
    photo: ["skybar", 1],
  },
  {
    id: "residence",
    name: "Dinner at Zenith",
    where: "Zenith, level 23",
    seats: "Up to 8 seated",
    note: "The long table, the piano and a chef, one floor below the roof.",
    photo: ["penthouse", 2],
  },
  {
    id: "hall",
    name: "The lounge",
    where: "Quay Hall, ground floor",
    seats: "Up to 60 standing",
    note: "Drinks along the glass before dinner upstairs, or a quiet morning launch.",
    photo: ["lobby", 2],
  },
];

export const QUESTIONS: [string, string][] = [
  ["When can I arrive and leave?", "Rooms are ready from 15:00, and yours until 12:00 on the day you leave. If you book late checkout, the room is yours until 18:00."],
  ["Can I really pick the exact room?", "Yes. Every room has its own name and number. Choose your dates and you see which ones are free, on the plan or on the tower itself, and the one you pick is the one you get."],
  ["Why do prices change from night to night?", "Fridays, Saturdays and the summer cost more. So do higher levels and the river side. The calendar shows the lowest price for each night before you choose."],
  ["How do I check in?", "From the My stay page, starting the day before you arrive. Your room key appears there once you have checked in."],
  ["Can I change my mind?", "You can cancel from My stay at no charge until the day before you arrive."],
];
