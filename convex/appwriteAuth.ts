import { httpAction } from "./_generated/server";
import { exchangeAppwriteToken } from "./lib/appwrite_auth";

export const token = httpAction((_ctx, request) => exchangeAppwriteToken(request));
