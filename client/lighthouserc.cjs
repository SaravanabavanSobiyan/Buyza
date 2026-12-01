const process = require("node:process");
module.exports = require("./scripts/lighthouseConfig.cjs").buildConfig(process.env);
