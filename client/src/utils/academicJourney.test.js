import academicJourney from "./academicJourney.js";

const { getJourneyMilestones } = academicJourney;

describe("four-stage academic journey", () => {
  it.each([{},
    { academicLevel: "Foundation / Entry", academicLevelVerified: true },
    { academicLevel: "Unknown", academicLevelVerified: true }])("does not guess an unrecognized or missing academic level: %j", (student) => {
    const milestones = getJourneyMilestones(student);
    expect(milestones.map(({ label }) => label)).toEqual(["Diploma", "Advanced Diploma", "Bachelor", "Graduation"]);
    expect(milestones.map(({ number }) => number)).toEqual([1, 2, 3, 4]);
    expect(milestones.every(({ status }) => status === "not-verified")).toBe(true);
  });

  it("highlights a recorded Diploma as current when the demo record is not verified", () => {
    const milestones = getJourneyMilestones({
      academicRecord: { academicLevel: "Diploma", verified: false },
      academicLevelVerified: false,
    });
    expect(milestones.map(({ status }) => status)).toEqual(["current", "not-verified", "not-verified", "not-verified"]);
  });

  it("keeps the recorded academic level independent of verification state", () => {
    const academicJourney = require("./academicJourney.js");
    expect(academicJourney.getRecordedAcademicLevel({ academicRecord: { academicLevel: "Diploma" } })).toBe("Diploma");
    expect(academicJourney.getRecordedAcademicLevel({ academicLevel: "Not Verified", recordedAcademicLevel: "Diploma" })).toBe("Diploma");
    expect(academicJourney.getRecordedAcademicLevel({})).toBeNull();
    expect(academicJourney.getVerificationStatus({ academicRecord: { academicLevel: "Diploma", verified: false } })).toBe(false);
  });

  it("matches Advanced Diploma exactly and never assumes Diploma completion", () => {
    expect(getJourneyMilestones({ academicLevel: "Advanced Diploma", academicLevelVerified: true }).map(({ status }) => status))
      .toEqual(["not-verified", "current", "upcoming", "upcoming"]);
  });

  it("uses explicit completion data without treating credit progress as graduation eligibility", () => {
    expect(getJourneyMilestones({ academicRecord: { academicLevel: "Bachelor", verified: true, completedStages: ["Diploma", "Advanced Diploma"] }, graduationProgress: 100 }).map(({ status }) => status))
      .toEqual(["completed", "completed", "current", "upcoming"]);
  });

  it("preserves stored academic level codes independently of milestone numbering", () => {
    expect(getJourneyMilestones({ academicRecord: { academicLevel: "Level 3", verified: true } })[1].status).toBe("current");
  });
});

it("keeps the CommonJS export callable after the production Babel transform", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const babel = require("@babel/core");
  const previousEnv = process.env.BABEL_ENV;
  try {
    process.env.BABEL_ENV = "production";
    const source = fs.readFileSync(path.resolve("src/utils/academicJourney.js"), "utf8");
    const { code } = babel.transformSync(source, {
      filename: path.resolve("src/utils/academicJourney.js"),
      babelrc: false, configFile: false,
      presets: [[require.resolve("babel-preset-react-app"), { runtime: "automatic" }]],
      caller: { name: "babel-loader", supportsStaticESM: true, supportsDynamicImport: true },
    });
    const utilityModule = { exports: {} };
    new Function("module", "exports", code)(utilityModule, utilityModule.exports);
    expect(typeof utilityModule.exports.getJourneyMilestones).toBe("function");
    expect(utilityModule.exports.getJourneyMilestones()).toHaveLength(4);
  } finally {
    if (previousEnv === undefined) delete process.env.BABEL_ENV;
    else process.env.BABEL_ENV = previousEnv;
  }
}, 30000);
