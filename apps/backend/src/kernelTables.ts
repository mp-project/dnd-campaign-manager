/**
 * The column builders of the kernel's drizzle-orm (`@dnd/backend/tables`), for the admin website's
 * own tables (schema `admin`): tables built with them work with the kernel's database and
 * operators. Kept apart from the kernel so drizzle-kit reads them without wiring the app.
 */
export * as pgCore from "drizzle-orm/pg-core";
