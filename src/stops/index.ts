import type { Stop } from "../stop";
import type { StopId } from "../town";
import { board } from "./board";
import { cake } from "./cake";
import { halt } from "./halt";
import { heave } from "./heave";
import { prawn } from "./prawn";
import { shop } from "./shop";

export const STOPS: Record<StopId, Stop> = { prawn, heave, shop, board, cake, halt };
