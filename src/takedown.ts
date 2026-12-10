// Takes something off the site for good, when somebody asks or it shouldn't be there. On the server, as the site's own user:
//   sudo -u driving DB=/var/lib/driving/driving.sqlite bun /srv/driving/5101/src/takedown.ts ID
// ID is the 25 letters after /r/, /watch/ or /t/ in the link. The league table catches up within a minute.
import { SqliteStore } from "./store-sqlite";

const [id = ""] = process.argv.slice(2), file = process.env["DB"];
if (!file || !/^[a-z0-9]{25}$/.test(id)) { console.error("Usage: DB=/path/to/driving.sqlite bun src/takedown.ts ID (the 25 letters from the link)"); process.exit(1); }
const store = new SqliteStore(file), gone = store.takeDown(id); store.close();
console.log(gone ? `Taken down: ${gone} ${gone === 1 ? "thing" : "things"}.` : "Nothing with that id. Our own lines can't be taken down this way.");
