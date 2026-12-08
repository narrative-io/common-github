// cache-uv's step: restores the project's archive. The action is JavaScript only so that save.js can run as its
// post step; ../s3-cache.js explains.
const { input, run, shouldSave } = require("../s3-cache.js");

// Every project's uv cache is the same folder, so a job that saves starts it empty: its archive then holds only its
// own project's packages.
process.exitCode = run("uv", "restore", input("working_directory"), { fresh: shouldSave() });
