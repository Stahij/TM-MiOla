import { z } from "zod";

export const productInput = z.object({
  name: z.string().trim().min(2).max(140),
  slug: z.string().trim().min(2).max(160).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  description: z.string().max(10000).default(""),
  priceMinor: z.number().int().min(0).max(100000000000),
  currency: z.enum(["RUB", "KZT", "BYN"]).default("RUB"),
  category: z.string().trim().min(2).max(100),
  materials: z.string().max(1000).default(""),
  dimensions: z.string().max(500).default(""),
  weightGrams: z.number().int().min(0).nullable().default(null),
  status: z.enum(["DRAFT", "PUBLISHED", "HIDDEN", "ARCHIVED"]).default("DRAFT"),
  stock: z.number().int().min(0).max(1000000).default(0),
  madeToOrder: z.boolean().default(false)
});
