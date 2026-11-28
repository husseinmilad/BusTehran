import { pgTable, serial, varchar, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

export const favoriteRoutes = pgTable("favorite_routes", {
  id: serial("id").primaryKey(),
  owner: varchar("owner", { length: 64 }).notNull(),
  originId: varchar("origin_id", { length: 24 }).notNull(),
  destinationId: varchar("destination_id", { length: 24 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [uniqueIndex("favorite_owner_route_unique").on(table.owner, table.originId, table.destinationId)]);
