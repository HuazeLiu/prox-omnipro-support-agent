import { citationsFromChunks, getPageContext, imagesFromChunks, searchManual } from "../lib/manual-index";
import {
  buildVisualHelpers,
  calculateDutyCycle,
  extractDutyInputs,
  generateTroubleshootingFlow,
  generateWiringHelper
} from "../lib/support-tools";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const tig = searchManual("For TIG welding, where should I connect the torch and ground clamp?");
assert(tig.some((chunk) => chunk.source === "owner-manual.pdf" && chunk.page === 24), "TIG setup should retrieve page 24");
const tigWiring = generateWiringHelper("TIG torch and ground clamp");
assert(tigWiring?.type === "wiring" && tigWiring.negative.includes("TIG Torch"), "TIG wiring helper should map torch to negative");
const tigHelpers = buildVisualHelpers("For TIG welding, where should I connect the torch and ground clamp?");
assert(tigHelpers.some((helper) => helper.type === "wiring"), "TIG setup should show wiring helper");

const flux = searchManual("What polarity should I use for flux-cored welding?");
assert(flux.some((chunk) => chunk.source === "owner-manual.pdf" && chunk.page === 13), "Flux polarity should retrieve page 13");
const fluxHelpers = buildVisualHelpers("What polarity should I use for flux-cored welding?");
assert(fluxHelpers.some((helper) => helper.type === "wiring"), "Flux-cored polarity should show polarity helper");

const duty = calculateDutyCycle(extractDutyInputs("What is the duty cycle for MIG at 200A on 240V?"));
assert(duty?.type === "duty-cycle" && duty.dutyCyclePercent === 25, "MIG 200A 240V duty cycle should be 25%");
const dutySearch = searchManual("What is the duty cycle for MIG at 200A on 240V?");
assert(dutySearch.some((chunk) => chunk.source === "owner-manual.pdf" && chunk.page === 7), "Duty cycle should retrieve page 7");
const dutyHelpers = buildVisualHelpers("What is the duty cycle for MIG at 200A on 240V?");
assert(dutyHelpers.some((helper) => helper.type === "duty-cycle"), "Duty cycle should show duty helper");
assert(!dutyHelpers.some((helper) => helper.type === "wiring"), "Duty cycle should not show wiring helper");

const flow = generateTroubleshootingFlow("My wire is feeding but I am not getting an arc");
assert(flow?.type === "flowchart" && flow.citation?.page === 43, "No-arc flow should cite troubleshooting page 43");
const noArc = searchManual("My wire is feeding but I am not getting an arc");
assert(noArc.some((chunk) => chunk.source === "owner-manual.pdf" && chunk.page === 43), "No-arc troubleshooting should retrieve page 43");
const noArcHelpers = buildVisualHelpers("My wire is feeding but I am not getting an arc");
assert(noArcHelpers.some((helper) => helper.type === "flowchart"), "No-arc troubleshooting should show troubleshooting helper");

const migSettings = searchManual("What settings should I start with for MIG welding 1/8 inch steel?");
assert(
  migSettings.some((chunk) => chunk.source === "selection-chart.pdf" && chunk.page === 1),
  "MIG 1/8 inch settings should retrieve selection chart"
);
const migSettingHelpers = buildVisualHelpers("What settings should I start with for MIG welding 1/8 inch steel?");
assert(migSettingHelpers.some((helper) => helper.type === "selection-chart"), "MIG 1/8 inch settings should show selection chart helper");
assert(!migSettingHelpers.some((helper) => helper.type === "wiring"), "MIG settings should not show wiring helper");

const citations = citationsFromChunks(tig);
const images = imagesFromChunks(tig);
assert(citations.length > 0, "Search results should produce citations");
assert(images.length > 0, "Search results should produce manual images");
assert(getPageContext("owner-manual.pdf", 7)?.text.includes("120 VAC"), "Page context should include specifications");

console.log("Sanity checks passed.");
