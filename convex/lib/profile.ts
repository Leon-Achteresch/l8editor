import { z } from "zod";

export const profileSchema = z.object({
  name: z.string().trim().max(200).nullable(),
  email: z.email().max(320).nullable(),
  imageUrl: z.url().max(2048).refine((value) => {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  }).nullable(),
});
