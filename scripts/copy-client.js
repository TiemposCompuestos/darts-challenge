"use strict";

const fs = require("node:fs");
const path = require("node:path");

const source = path.join(__dirname, "..", "src", "client");
const target = path.join(__dirname, "..", "dist", "client");

fs.rmSync(target, { recursive: true, force: true });
fs.cpSync(source, target, { recursive: true });
