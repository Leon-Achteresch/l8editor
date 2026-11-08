import { httpRouter } from "convex/server";
import { check, download } from "./desktopUpdates";

import { callback } from "./canva";

import { token } from "./appwriteAuth";

const http = httpRouter();
http.route({ path: "/auth/appwrite/token", method: "POST", handler: token });
http.route({ path: "/canva/callback", method: "GET", handler: callback });
http.route({ path: "/desktop/updates/check", method: "GET", handler: check });
http.route({ path: "/desktop/updates/download", method: "GET", handler: download });
http.route({ path: "/downloads", method: "GET", handler: download });
export default http;
