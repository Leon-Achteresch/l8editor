import { httpRouter } from "convex/server";
import { check, download } from "./desktopUpdates";

const http = httpRouter();
http.route({ path: "/desktop/updates/check", method: "GET", handler: check });
http.route({ path: "/desktop/updates/download", method: "GET", handler: download });
http.route({ path: "/downloads", method: "GET", handler: download });
export default http;
