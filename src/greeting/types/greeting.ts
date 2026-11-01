import type { greetingInputSchema } from "../lib/greeting";

import { z } from "zod";

export type GreetingInput = z.infer<typeof greetingInputSchema>;
