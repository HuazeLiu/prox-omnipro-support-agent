import type { Citation, VisualHelper } from "./types";

type DutyPoint = { amps: number; duty: number };

const DUTY_TABLE: Record<string, Record<string, DutyPoint[]>> = {
  mig: {
    "120": [
      { amps: 100, duty: 40 },
      { amps: 75, duty: 100 }
    ],
    "240": [
      { amps: 200, duty: 25 },
      { amps: 130, duty: 60 },
      { amps: 115, duty: 100 }
    ]
  },
  tig: {
    "120": [
      { amps: 125, duty: 40 },
      { amps: 105, duty: 60 },
      { amps: 90, duty: 100 }
    ],
    "240": [
      { amps: 175, duty: 30 },
      { amps: 125, duty: 60 },
      { amps: 105, duty: 100 }
    ]
  },
  stick: {
    "120": [
      { amps: 80, duty: 40 },
      { amps: 70, duty: 60 },
      { amps: 60, duty: 100 }
    ],
    "240": [
      { amps: 175, duty: 25 },
      { amps: 115, duty: 60 },
      { amps: 100, duty: 100 }
    ]
  }
};

const DUTY_CITATION: Citation = {
  source: "owner-manual.pdf",
  page: 7,
  section: "Specifications"
};

export function calculateDutyCycle(input: {
  process?: string;
  inputVoltage?: string;
  amperage?: number;
}): VisualHelper | null {
  const process = normalizeProcess(input.process) ?? "mig";
  const voltage = input.inputVoltage?.includes("120") ? "120" : input.inputVoltage?.includes("240") ? "240" : "240";
  const points = DUTY_TABLE[process]?.[voltage];
  if (!points?.length) return null;

  const requestedAmps = input.amperage ?? points[0].amps;
  const exact = points.find((point) => point.amps === requestedAmps);
  const conservative = exact ?? points.find((point) => requestedAmps >= point.amps) ?? points[points.length - 1];
  const weldMinutes = Math.round((conservative.duty / 10) * 10) / 10;
  const restMinutes = Math.max(0, Math.round((10 - weldMinutes) * 10) / 10);

  return {
    type: "duty-cycle",
    title: `${labelProcess(process)} duty cycle at ${conservative.amps} A on ${voltage} V`,
    process: labelProcess(process),
    inputVoltage: `${voltage} VAC`,
    amperage: conservative.amps,
    dutyCyclePercent: conservative.duty,
    weldMinutes,
    restMinutes,
    citation: DUTY_CITATION
  };
}

export function generateTroubleshootingFlow(query: string): VisualHelper | null {
  const lower = query.toLowerCase();
  if (!hasTroubleshootingIntent(lower)) return null;

  const issue =
    lower.includes("porosity")
      ? "porosity"
      : lower.includes("bird") || lower.includes("nest")
        ? "birdnesting"
        : lower.includes("burnback") || lower.includes("burn back")
          ? "burnback"
          : lower.includes("no arc") ||
              lower.includes("not getting an arc") ||
              lower.includes("does not ignite") ||
              lower.includes("wire feeds but no arc") ||
              lower.includes("wire is feeding")
            ? "no arc"
            : lower.includes("penetration")
              ? "poor penetration"
              : lower.includes("unstable") || lower.includes("bad weld quality")
                ? "unstable arc"
                : "";

  if (!issue) return null;

  const flows: Record<string, { steps: string[]; citation: Citation }> = {
    porosity: {
      citation: { source: "owner-manual.pdf", page: 36, section: "Welding Tips" },
      steps: [
        "Confirm the workpiece is bare clean metal, with no oil, paint, rust, or moisture.",
        "For MIG/TIG, verify shielding gas is connected, flowing, and not blown away by drafts.",
        "Check polarity and process mode, then run a short test weld on scrap.",
        "If porosity remains, inspect nozzle/contact tip condition and gas hose connections."
      ]
    },
    birdnesting: {
      citation: { source: "owner-manual.pdf", page: 42, section: "Maintenance and Troubleshooting" },
      steps: [
        "Reduce wire feed pressure if it is excessive.",
        "Confirm the contact tip size matches the wire.",
        "Reseat the MIG gun cable connector fully in the wire feed mechanism.",
        "Inspect the liner for damage or restriction."
      ]
    },
    burnback: {
      citation: { source: "owner-manual.pdf", page: 41, section: "Maintenance and Troubleshooting" },
      steps: [
        "Inspect and clean the contact tip and nozzle after the gun cools.",
        "Confirm the contact tip matches the installed wire size.",
        "Check wire feed speed and drive tension with a scrap test.",
        "Replace the contact tip if the hole is worn, oblong, melted, or dirty."
      ]
    },
    "no arc": {
      citation: { source: "owner-manual.pdf", page: 43, section: "Maintenance and Troubleshooting" },
      steps: [
        "Make sure the ground clamp contacts clean bare metal on the workpiece.",
        "Verify the contact tip is the proper size for the wire.",
        "Replace or clean an excessively worn or dirty contact tip.",
        "Confirm the selected welding mode and polarity match the process."
      ]
    },
    "poor penetration": {
      citation: { source: "owner-manual.pdf", page: 34, section: "Welding Tips" },
      steps: [
        "Clean the joint to bare metal and clamp the workpieces.",
        "Chamfer or bevel thicker material so the weld can reach the root.",
        "Increase heat only within the manual's recommended setting range.",
        "Practice on scrap of the same thickness before welding the final part."
      ]
    },
    "unstable arc": {
      citation: { source: "owner-manual.pdf", page: 42, section: "Maintenance and Troubleshooting" },
      steps: [
        "Check whether wire is feeding smoothly.",
        "Inspect contact tip or liner size and wear.",
        "Check wire feed speed.",
        "Tighten MIG gun and ground cable connections.",
        "Verify polarity and gas coverage."
      ]
    }
  };

  const flow = flows[issue];
  return {
    type: "flowchart",
    title: `Troubleshooting flow: ${issue}`,
    issue,
    steps: flow.steps,
    citation: flow.citation
  };
}

export function generateWiringHelper(query: string): VisualHelper | null {
  const lower = query.toLowerCase();
  if (!hasWiringIntent(lower)) return null;

  if (lower.includes("flux") || lower.includes("fcaw") || lower.includes("gasless")) {
    return {
      type: "wiring",
      title: "Flux-cored gasless polarity",
      process: "Flux-Cored / FCAW",
      positive: "Ground Clamp Cable",
      negative: "Wire Feed Power Cable",
      notes: ["Manual calls this DCEN setup.", "Use this for flux-cored gasless welding."]
    };
  }
  if (lower.includes("mig") || lower.includes("solid core") || lower.includes("gas shield")) {
    return {
      type: "wiring",
      title: "MIG solid-core gas-shielded polarity",
      process: "MIG / GMAW",
      positive: "Wire Feed Power Cable",
      negative: "Ground Clamp Cable",
      notes: ["Manual calls this DCEP setup.", "Use shielding gas appropriate to the material."]
    };
  }
  if (lower.includes("tig")) {
    return {
      type: "wiring",
      title: "TIG cable setup",
      process: "TIG / GTAW",
      positive: "Ground Clamp Cable",
      negative: "TIG Torch Cable",
      notes: ["TIG torch is sold separately.", "The foot pedal plugs into the internal foot pedal socket."]
    };
  }
  if (lower.includes("stick") || lower.includes("smaw") || lower.includes("electrode holder")) {
    return {
      type: "wiring",
      title: "Stick setup check",
      process: "Stick / SMAW",
      positive: "Depends on electrode recommendation",
      negative: "Depends on electrode recommendation",
      notes: [
        "The manual points stick users to the setup/settings chart for electrode-specific polarity.",
        "Do not assume polarity unless the electrode package or chart supports it."
      ]
    };
  }
  return null;
}

export function generateSelectionChartHelper(query: string): VisualHelper | null {
  if (!hasSelectionChartIntent(query.toLowerCase())) return null;
  return {
    type: "selection-chart",
    title: "Welder setup selection chart",
    source: "selection-chart.pdf",
    page: 1,
    reason:
      "Use this chart for material thickness, wire diameter, voltage, wire speed, shielding gas, and process starting points.",
    citation: {
      source: "selection-chart.pdf",
      page: 1,
      section: "Welder Setup Selection Chart"
    }
  };
}

export function buildVisualHelpers(question: string): VisualHelper[] {
  const helpers: VisualHelper[] = [];
  const wiring = generateWiringHelper(question);
  if (wiring) helpers.push(wiring);

  if (hasDutyCycleIntent(question.toLowerCase())) {
    const duty = calculateDutyCycle(extractDutyInputs(question));
    if (duty) helpers.push(duty);
  }

  const flow = generateTroubleshootingFlow(question);
  if (flow) helpers.push(flow);

  const selectionChart = generateSelectionChartHelper(question);
  if (selectionChart) helpers.push(selectionChart);

  return helpers;
}

export function needsSafetyWarning(query: string): boolean {
  return (
    /power|wiring|wire|polarity|gas|torch|clamp|electrode|troubleshoot|symptom|problem|opening|open the machine|changing parts|replace|repair/i.test(
      query
    ) || hasWiringIntent(query.toLowerCase()) || hasTroubleshootingIntent(query.toLowerCase())
  );
}

export function extractDutyInputs(query: string): { process?: string; inputVoltage?: string; amperage?: number } {
  const amperageMatch = query.match(/(\d{2,3})\s*a\b/i);
  const voltageMatch = query.match(/\b(120|240)\s*v/i);
  return {
    process: normalizeProcess(query) ?? undefined,
    inputVoltage: voltageMatch?.[1],
    amperage: amperageMatch ? Number(amperageMatch[1]) : undefined
  };
}

function normalizeProcess(input?: string | null): "mig" | "tig" | "stick" | null {
  const lower = (input ?? "").toLowerCase();
  if (lower.includes("tig")) return "tig";
  if (lower.includes("stick") || lower.includes("smaw")) return "stick";
  if (lower.includes("mig") || lower.includes("flux") || lower.includes("fcaw")) return "mig";
  return null;
}

function labelProcess(process: string): string {
  return process === "tig" ? "TIG" : process === "stick" ? "Stick" : "MIG / Flux-Cored";
}

function hasWiringIntent(lower: string): boolean {
  return /polarity|socket|cable|torch|work clamp|ground clamp|setup|set up|connector|connect|lead|tig setup|mig setup|stick setup|flux(?:-|\s*)cored setup|fcaw setup/i.test(
    lower
  );
}

function hasDutyCycleIntent(lower: string): boolean {
  return /duty cycle|weld\/rest|weld rest|rest time|overheat|overheating|thermal shutdown|continuous operation|continuous|rated output|amperage|amps?\b|\d{2,3}\s*a\b/i.test(
    lower
  );
}

function hasTroubleshootingIntent(lower: string): boolean {
  return /porosity|no arc|poor penetration|bird(?:'s)?nest|bird nesting|burnback|burn back|unstable arc|wire feeds but no arc|wire is feeding|bad weld quality|troubleshoot|not getting an arc|does not ignite/i.test(
    lower
  );
}

function hasSelectionChartIntent(lower: string): boolean {
  if (/input voltage|power input|support(?:s|ed)? voltage|what voltage/i.test(lower)) return false;
  return /material thickness|thickness|wire diameter|wire size|process selection|initial settings|starting settings|start with|settings|voltage setting|wire speed|shielding gas|1\/8|1\/4|steel|aluminum|chart/i.test(
    lower
  );
}
