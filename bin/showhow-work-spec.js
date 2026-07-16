#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";
import {
  checkSafetyRegressions,
  createOpenAICompatibleGenerator,
  diffWorkSpecs,
  generateWorkSpecDraft,
  hashWorkSpec,
  validateWorkSpec,
} from "../src/index.js";

const [command, ...paths] = process.argv.slice(2);

async function readJson(path) {
  return JSON.parse(await readFile(path, "utf8"));
}

function usage() {
  console.error("Usage:");
  console.error("  showhow-work-spec validate <spec.json>");
  console.error("  showhow-work-spec hash <spec.json>");
  console.error("  showhow-work-spec diff <base.json> <proposed.json>");
  console.error("  showhow-work-spec safety <base.json> <proposed.json>");
  console.error("  showhow-work-spec generate <notes.txt> <output.json>");
}

try {
  if (command === "validate" && paths.length === 1) {
    const result = validateWorkSpec(await readJson(paths[0]));
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = result.ok ? 0 : 1;
  } else if (command === "hash" && paths.length === 1) {
    console.log(hashWorkSpec(await readJson(paths[0])));
  } else if (command === "diff" && paths.length === 2) {
    console.log(JSON.stringify(diffWorkSpecs(await readJson(paths[0]), await readJson(paths[1])), null, 2));
  } else if (command === "safety" && paths.length === 2) {
    const result = checkSafetyRegressions(await readJson(paths[0]), await readJson(paths[1]));
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = result.ok ? 0 : 2;
  } else if (command === "generate" && paths.length === 2) {
    const [inputPath, outputPath] = paths;
    const generate = createOpenAICompatibleGenerator({
      baseUrl: process.env.SHOWHOW_AI_BASE_URL || "http://localhost:11434/v1",
      model: process.env.SHOWHOW_AI_MODEL || "",
      apiKey: process.env.SHOWHOW_AI_API_KEY || "",
    });
    const spec = await generateWorkSpecDraft({
      sourceText: await readFile(inputPath, "utf8"),
      processId: process.env.SHOWHOW_PROCESS_ID || "generated-work",
      name: process.env.SHOWHOW_PROCESS_NAME || "",
      generate,
    });
    await writeFile(outputPath, `${JSON.stringify(spec, null, 2)}\n`, { flag: "wx" });
    console.log(`Wrote ${outputPath}. Review and approve the draft before operational use.`);
  } else {
    usage();
    process.exitCode = 64;
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
