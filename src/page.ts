import { readFileSync } from "node:fs";
import { join } from "node:path";

const clientDirectory = join(__dirname, "client");
const template = readFileSync(join(clientDirectory, "index.html"), "utf8");
const styles = readFileSync(join(clientDirectory, "styles.css"), "utf8");
const app = readFileSync(join(clientDirectory, "app.js"), "utf8");

const OPENING_BALANCES = "/*__OPENING_BALANCES__*/[]";

export const renderPage = (openingBalances: number[]): string =>
  template
    .replace("/*__STYLES__*/", () => styles)
    .replace("/*__APP_JS__*/", () => app)
    .replace(OPENING_BALANCES, () => JSON.stringify(openingBalances));
