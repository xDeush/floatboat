"use strict";
const fs = require("fs"), path = require("path"), root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8"), box = {};
new Function("self", read("js/results.js"))(box);
module.exports = { root, read, results: box.LabResults, P: require("../js/physics.js"), F: require("../js/floor.js"), L: require("../js/plans.js"), S: require("../js/schematic.js"), DIRS: ["east", "south", "west", "north"] };
