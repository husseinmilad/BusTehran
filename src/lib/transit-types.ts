export type LineType = "brt" | "city" | "feeder" | "night" | "special";
export type LineFilter = "all" | LineType;

export interface Station {
  id: string;
  name: string;
  lat: number;
  lng: number;
  lines: number[];
  distance?: number;
}

export interface TransitLine {
  id: number;
  type: LineType;
  from: string;
  to: string;
  stopCount: number;
  color: string;
}

export interface LineDetail extends TransitLine {
  stations: Station[];
  reverseStations: Station[];
}

export interface JourneySegment {
  type: "bus" | "walk";
  line?: number;
  lineType?: LineType;
  color?: string;
  from: Station;
  to: Station;
  stopCount: number;
  distance?: number;
  minutes: number;
  stops: Station[];
}

export interface Journey {
  origin: Station;
  destination: Station;
  segments: JourneySegment[];
  minutes: number;
  transfers: number;
}

export interface FavoriteRoute {
  id: number;
  originId: string;
  destinationId: string;
  originName: string;
  destinationName: string;
  createdAt: string;
}

export const lineTypeNames: Record<LineType, string> = {
  brt: "تندرو BRT",
  city: "اتوبوس شهری",
  feeder: "خط مکمل",
  night: "شبانه",
  special: "ویژه و سریع",
};

export const persianNumber = (value: string | number) => String(value).replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);
export function shortLineName(id: number) {
  if (id >= 101 && id <= 110) return `BRT ${persianNumber(id - 100)}`;
  return `خط ${persianNumber(id)}`;
}
