export const AMENITIES = {
  lift: "Lift",
  power_backup: "Power backup",
  car_parking: "Car parking",
  bike_parking: "Bike parking",
  security: "Guard at the gate",
  water: "Water all day",
  balcony: "Balcony",
  ac: "Air conditioning",
  geyser: "Geyser",
  kitchen: "Fitted kitchen",
  wardrobes: "Wardrobes",
  washing_machine: "Washing machine",
  gym: "Gym",
  pool: "Swimming pool",
  clubhouse: "Clubhouse",
  garden: "Garden or play area",
  pets: "Pets allowed",
} as const;

export type Amenity = keyof typeof AMENITIES;
export const AMENITY_KEYS = Object.keys(AMENITIES) as [Amenity, ...Amenity[]];

export function amenityNames(keys: string[]): string[] {
  return AMENITY_KEYS.filter((k) => keys.includes(k)).map((k) => AMENITIES[k]);
}
