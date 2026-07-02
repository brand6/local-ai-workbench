import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  applyHookHubSuiteToProject,
  convertHookPayloadForTool,
  createHookHubSuite,
  exportHookHubSuite,
  hookSuitePayloadForTool,
  importHookHubSuiteJson,
  listHookHub,
  listProjectHookState,
  removeProjectHookBinding,
  shareProjectHooksToHookHub,
  syncHookHubSuiteToEnabledProjects,
  updateHookHubSuite,
  writeProjectHooks
} from "../src/server/hookhub/hookhub.js";
import { AppDatabase } from "../src/server/storage/database.js";
import { cleanup, testDir } from "./helpers.js";

let directory: string | null = null;

afterEach(() => {
  if (directory) cleanup(directory);
  directory = null;
});

describe("HookHub", () => {
  it("converts Claude command hook payloads to Codex native and simple tool hook payloads", () => {
    const claudePayload = {
      PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "npm test", timeout: 10 }] }],
      SessionStart: [{ hooks: [{ type: "command", command: "node hooks/session-start.js", async: false }] }]
    };

    expect(convertHookPayloadForTool(claudePayload, "claude", "codex")).toEqual(claudePayload);
    expect(convertHookPayloadForTool(claudePayload, "claude", "qwen")).toEqual({
      pre: [{ matcher: "Bash", command: "npm test", timeout: 10 }],
      session_start: [{ command: "node hooks/session-start.js", async: false }]
    });
    expect(
      convertHookPayloadForTool(
        { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "npm test", timeout: 10 }] }] },
        "claude",
        "kimi"
      )
    ).toEqual([{ event: "PreToolUse", matcher: "Bash", command: "npm test", timeout: 10 }]);
    expect(
      convertHookPayloadForTool(
        { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "npm test", timeout: 10 }] }] },
        "claude",
        "codebuddy"
      )
    ).toEqual({ PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "npm test", timeout: 10 }] }] });
    expect(
      convertHookPayloadForTool(
        { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "npm test", timeout: 10 }] }] },
        "codebuddy",
        "codex"
      )
    ).toEqual({ PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "npm test", timeout: 10 }] }] });
  });

  it("resolves real auto-commit HookHub suites without relying on lossy cross-tool conversion", () => {
    const claudeAutoCommitPayload = {
      Stop: [
        {
          hooks: [
            {
              command: 'cd "$CLAUDE_PROJECT_DIR" && git add -A && git diff --cached --quiet || git commit -m "auto-commit: session end $(date +%Y%m%d_%H%M%S)"',
              timeout: 30,
              type: "command"
            }
          ]
        }
      ]
    };
    const codexAutoCommitPayload = {
      Stop: [
        {
          hooks: [
            {
              type: "command",
              command: String.raw`powershell.exe -NoProfile -ExecutionPolicy Bypass -File ".\.codex\hooks\codex-autocommit.ps1"`,
              commandWindows: String.raw`powershell.exe -NoProfile -ExecutionPolicy Bypass -File ".\.codex\hooks\codex-autocommit.ps1"`,
              statusMessage: "Committing workspace changes",
              timeout: 120
            }
          ]
        }
      ]
    };

    expect(convertHookPayloadForTool(claudeAutoCommitPayload, "claude", "codex")).toEqual(claudeAutoCommitPayload);
    expect(convertHookPayloadForTool(codexAutoCommitPayload, "codex", "claude")).toBeNull();
    expect(hookSuitePayloadForTool({ claude: claudeAutoCommitPayload, codex: codexAutoCommitPayload }, "claude")).toEqual(claudeAutoCommitPayload);
    expect(hookSuitePayloadForTool({ claude: claudeAutoCommitPayload, codex: codexAutoCommitPayload }, "codex")).toEqual(codexAutoCommitPayload);
  });

  it("materializes Codex auto-commit companion script during apply and sync", () => {
    directory = testDir("hookhub-codex-autocommit-companion");
    const db = new AppDatabase(directory);
    const projectRoot = path.join(directory, "repo");
    const codexDir = path.join(projectRoot, ".codex");
    fs.mkdirSync(codexDir, { recursive: true });
    fs.writeFileSync(
      path.join(codexDir, "hooks.json"),
      JSON.stringify(
        {
          model: "gpt-5",
          Stop: [{ hooks: [{ type: "command", command: "legacy-root" }] }],
          hooks: { Stop: [{ hooks: [{ type: "command", command: "old-nested" }] }] }
        },
        null,
        2
      ),
      "utf8"
    );
    const project = db.addProject(projectRoot).project;
    db.replaceProjectToolTargets(project.id, ["codex"]);
    const codexAutoCommitPayload = {
      Stop: [
        {
          hooks: [
            {
              type: "command",
              command: String.raw`powershell.exe -NoProfile -ExecutionPolicy Bypass -File ".\.codex\hooks\codex-autocommit.ps1"`,
              commandWindows: String.raw`powershell.exe -NoProfile -ExecutionPolicy Bypass -File ".\.codex\hooks\codex-autocommit.ps1"`,
              timeout: 120
            }
          ]
        }
      ]
    };
    const suite = createHookHubSuite(db, { name: "Codex auto commit", payloads: { codex: codexAutoCommitPayload } });

    applyHookHubSuiteToProject(db, project, "codex", suite.suiteId, { mode: "overwrite" });
    const configPath = path.join(projectRoot, ".codex", "hooks.json");
    const scriptPath = path.join(projectRoot, ".codex", "hooks", "codex-autocommit.ps1");

    const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
    expect(config).toMatchObject({ model: "gpt-5", hooks: codexAutoCommitPayload });
    expect(config.Stop).toBeUndefined();
    expect(fs.existsSync(scriptPath)).toBe(true);
    const script = fs.readFileSync(scriptPath, "utf8");
    expect(script).toContain("git add");
    expect(script).toContain("$PSScriptRoot");
    expect(script).not.toContain("github-repo-manager");
    expect(listProjectHookState(db, project).tools.find((tool) => tool.toolId === "codex")).toMatchObject({ status: "current" });

    fs.rmSync(scriptPath, { force: true });
    expect(listProjectHookState(db, project).tools.find((tool) => tool.toolId === "codex")).toMatchObject({
      status: "outdated",
      reason: expect.stringContaining(path.join(".codex", "hooks", "codex-autocommit.ps1"))
    });

    const sync = syncHookHubSuiteToEnabledProjects(db, suite.suiteId);
    expect(sync.updated.map((item) => item.toolId)).toEqual(["codex"]);
    expect(fs.existsSync(scriptPath)).toBe(true);
    expect(listProjectHookState(db, project).tools.find((tool) => tool.toolId === "codex")).toMatchObject({ status: "current" });
    db.close();
  });
  it("applies and syncs converted Claude hook suites to Qwen", () => {
    directory = testDir("hookhub-qwen-converted-claude");
    const db = new AppDatabase(directory);
    const projectRoot = path.join(directory, "repo");
    fs.mkdirSync(projectRoot, { recursive: true });
    const project = db.addProject(projectRoot).project;
    db.replaceProjectToolTargets(project.id, ["qwen"]);
    const suite = createHookHubSuite(db, {
      name: "Claude 来源检查",
      payloads: {
        claude: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "npm test", timeout: 10 }] }] }
      }
    });

    const applied = applyHookHubSuiteToProject(db, project, "qwen", suite.suiteId);
    const configPath = path.join(projectRoot, ".qwen", "settings.json");

    expect(applied).toMatchObject({ toolId: "qwen", status: "current", configPath });
    expect(JSON.parse(fs.readFileSync(configPath, "utf8")).hooks).toEqual({ pre: [{ matcher: "Bash", command: "npm test", timeout: 10 }] });
    expect(listProjectHookState(db, project).tools.find((tool) => tool.toolId === "qwen")).toMatchObject({ status: "current" });

    const updatedSuite = updateHookHubSuite(db, suite.suiteId, {
      payloads: {
        ...suite.payloads,
        claude: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "npm run lint" }] }] }
      }
    });
    expect(listProjectHookState(db, project).tools.find((tool) => tool.toolId === "qwen")).toMatchObject({ status: "outdated" });

    const sync = syncHookHubSuiteToEnabledProjects(db, updatedSuite.suiteId);
    expect(sync.updated.map((item) => item.toolId)).toEqual(["qwen"]);
    expect(JSON.parse(fs.readFileSync(configPath, "utf8")).hooks).toEqual({ pre: [{ matcher: "Bash", command: "npm run lint" }] });
    expect(listProjectHookState(db, project).tools.find((tool) => tool.toolId === "qwen")).toMatchObject({ status: "current" });
    db.close();
  });

  it("updates a bound suite from current project hooks without reapplying stale payload", () => {
    directory = testDir("hookhub-update-bound-suite-current-hooks");
    const db = new AppDatabase(directory);
    const projectRoot = path.join(directory, "repo");
    fs.mkdirSync(projectRoot, { recursive: true });
    const project = db.addProject(projectRoot).project;
    db.replaceProjectToolTargets(project.id, ["codex"]);
    const oldHooks = { Stop: [{ hooks: [{ type: "command", command: "old-command", timeout: 30 }] }] };
    const currentHooks = { Stop: [{ hooks: [{ type: "command", command: "current-command", timeout: 120 }] }] };
    const suite = createHookHubSuite(db, { name: "Codex auto commit", payloads: { codex: oldHooks } });

    applyHookHubSuiteToProject(db, project, "codex", suite.suiteId);
    const firstConfig = JSON.parse(fs.readFileSync(path.join(projectRoot, ".codex", "hooks.json"), "utf8"));
    expect(firstConfig.hooks).toEqual(oldHooks);
    expect(firstConfig.Stop).toBeUndefined();
    expect(listProjectHookState(db, project).tools.find((tool) => tool.toolId === "codex")?.status).toBe("current");

    fs.writeFileSync(path.join(projectRoot, ".codex", "hooks.json"), JSON.stringify(oldHooks, null, 2), "utf8");
    writeProjectHooks(db, project, "codex", currentHooks);
    const rewrittenConfig = JSON.parse(fs.readFileSync(path.join(projectRoot, ".codex", "hooks.json"), "utf8"));
    expect(rewrittenConfig.hooks).toEqual(currentHooks);
    expect(rewrittenConfig.Stop).toBeUndefined();
    expect(listProjectHookState(db, project).tools.find((tool) => tool.toolId === "codex")?.status).toBe("drifted");

    const result = applyHookHubSuiteToProject(db, project, "codex", suite.suiteId, { mode: "update-bound-suite-then-overwrite" });
    const config = JSON.parse(fs.readFileSync(path.join(projectRoot, ".codex", "hooks.json"), "utf8"));

    expect(result.suite.payloads.codex).toEqual(currentHooks);
    expect(db.getHookHubSuite(suite.suiteId)?.payloads.codex).toEqual(currentHooks);
    expect(config.hooks).toEqual(currentHooks);
    expect(listProjectHookState(db, project).tools.find((tool) => tool.toolId === "codex")?.status).toBe("current");
    db.close();
  });

  it("marks Kimi project hooks unsupported because Kimi has no project-level hook config", () => {
    directory = testDir("hookhub-kimi-project-state");
    const db = new AppDatabase(directory);
    const projectRoot = path.join(directory, "repo");
    fs.mkdirSync(projectRoot, { recursive: true });
    const project = db.addProject(projectRoot).project;
    db.replaceProjectToolTargets(project.id, ["kimi"]);
    const suite = createHookHubSuite(db, {
      name: "Kimi 检查",
      payloads: {
        kimi: [{ event: "PreToolUse", matcher: "Bash", command: "npm test", timeout: 5 }]
      }
    });

    expect(listProjectHookState(db, project).tools.find((tool) => tool.toolId === "kimi")).toMatchObject({
      supported: false,
      status: "unsupported",
      configPath: null
    });
    expect(() => applyHookHubSuiteToProject(db, project, "kimi", suite.suiteId)).toThrow(/没有项目级 hook 配置机制/);
    expect(fs.existsSync(path.join(projectRoot, ".kimi-code", "config.toml"))).toBe(false);
    db.close();
  });

  it("applies CodeBuddy hook suites to project settings while preserving unrelated settings", () => {
    directory = testDir("hookhub-codebuddy-project-state");
    const db = new AppDatabase(directory);
    const projectRoot = path.join(directory, "repo");
    const settingsPath = path.join(projectRoot, ".codebuddy", "settings.local.json");
    fs.mkdirSync(path.dirname(settingsPath), { recursive: true });
    fs.writeFileSync(
      settingsPath,
      JSON.stringify({ language: "English", hooks: { Stop: [{ hooks: [{ type: "command", command: "old" }] }] } }, null, 2),
      "utf8"
    );
    const project = db.addProject(projectRoot).project;
    db.replaceProjectToolTargets(project.id, ["codebuddy"]);
    const suite = createHookHubSuite(db, {
      name: "CodeBuddy 检查",
      payloads: {
        codebuddy: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "npm test" }] }] }
      }
    });

    expect(listProjectHookState(db, project).tools.find((tool) => tool.toolId === "codebuddy")).toMatchObject({ status: "unmanaged", configPath: settingsPath });

    const applied = applyHookHubSuiteToProject(db, project, "codebuddy", suite.suiteId, { mode: "overwrite" });
    const config = JSON.parse(fs.readFileSync(settingsPath, "utf8"));

    expect(applied).toMatchObject({ status: "current", configPath: settingsPath, backup: { mode: "local-backup" } });
    expect(config.language).toBe("English");
    expect(config.hooks).toEqual(suite.payloads.codebuddy);
    expect(listProjectHookState(db, project).tools.find((tool) => tool.toolId === "codebuddy")).toMatchObject({ status: "current" });
    db.close();
  });

  it("stores unique multi-tool suites with stable suite ids and exports without bindings", () => {
    directory = testDir("hookhub-suite-library");
    const db = new AppDatabase(directory);

    const suite = createHookHubSuite(db, {
      name: "安全检查",
      description: "阻止危险命令",
      riskNotes: "命令 hook 会运行本地检查",
      requiredEnv: ["AUDIT_TOKEN", "AUDIT_TOKEN"],
      payloads: {
        claude: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "node guard.js" }] }] },
        codex: { shell: [{ command: "node guard.js" }] }
      }
    });

    expect(suite.toolIds.sort()).toEqual(["claude", "codex"]);
    expect(suite.requiredEnv).toEqual(["AUDIT_TOKEN"]);
    expect(() => createHookHubSuite(db, { name: "安全检查" })).toThrow("HookHub suite name 已存在");

    const renamed = updateHookHubSuite(db, suite.suiteId, {
      name: "安全检查 v2",
      payloads: { ...suite.payloads, qwen: { hooks: [{ command: "qwen-check" }] } }
    });
    expect(renamed.suiteId).toBe(suite.suiteId);
    expect(renamed.toolIds.sort()).toEqual(["claude", "codex", "qwen"]);
    expect(listHookHub(db, "AUDIT_TOKEN").suites[0]?.suiteId).toBe(suite.suiteId);

    const exported = exportHookHubSuite(db, suite.suiteId);
    expect(exported.format).toBe("hookhub-suite-v1");
    expect(JSON.stringify(exported)).not.toContain("projectId");

    const conflict = importHookHubSuiteJson(db, JSON.stringify(exported));
    expect(conflict).toMatchObject({ action: "needs-confirmation", conflict: { suiteId: suite.suiteId } });
    db.close();
  });

  it("detects project hook states by hooks-section fingerprints and preserves unrelated settings while applying", () => {
    directory = testDir("hookhub-project-state");
    const db = new AppDatabase(directory);
    const projectRoot = path.join(directory, "repo");
    fs.mkdirSync(path.join(projectRoot, ".claude"), { recursive: true });
    fs.mkdirSync(path.join(projectRoot, ".codex"), { recursive: true });
    fs.mkdirSync(path.join(projectRoot, ".qwen"), { recursive: true });
    fs.mkdirSync(path.join(projectRoot, ".qoder"), { recursive: true });
    fs.writeFileSync(path.join(projectRoot, ".claude", "settings.json"), JSON.stringify({ model: "sonnet", hooks: { Stop: [{ command: "old" }] } }, null, 2), "utf8");
    fs.writeFileSync(path.join(projectRoot, ".codex", "hooks.json"), JSON.stringify({ model: "gpt-5", hooks: { pre: [{ command: "old" }] } }, null, 2), "utf8");
    fs.writeFileSync(path.join(projectRoot, ".qwen", "settings.local.json"), JSON.stringify({ keep: true, hooks: { pre: [{ command: "old" }] } }, null, 2), "utf8");

    const project = db.addProject(projectRoot).project;
    db.replaceProjectToolTargets(project.id, ["claude", "codex", "qwen", "qoder"]);
    const suite = createHookHubSuite(db, {
      name: "格式检查",
      payloads: {
        claude: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "npm test" }] }] },
        codex: { pre: [{ command: "npm test" }] },
        qwen: { pre: [{ command: "npm test" }] },
        qoder: { pre: [{ command: "npm test" }] }
      }
    });

    const initial = listProjectHookState(db, project);
    expect(initial.tools.find((tool) => tool.toolId === "claude")?.status).toBe("unmanaged");

    const appliedClaude = applyHookHubSuiteToProject(db, project, "claude", suite.suiteId, { mode: "overwrite" });
    const appliedCodex = applyHookHubSuiteToProject(db, project, "codex", suite.suiteId, { mode: "overwrite" });
    const appliedQwen = applyHookHubSuiteToProject(db, project, "qwen", suite.suiteId, { mode: "overwrite" });
    const appliedQoder = applyHookHubSuiteToProject(db, project, "qoder", suite.suiteId);

    expect(appliedClaude.backup.mode).toBe("local-backup");
    expect(fs.existsSync(appliedClaude.backup.backupPath as string)).toBe(true);
    expect(JSON.parse(fs.readFileSync(path.join(projectRoot, ".claude", "settings.json"), "utf8"))).toMatchObject({
      model: "sonnet",
      hooks: suite.payloads.claude
    });
    expect(JSON.parse(fs.readFileSync(path.join(projectRoot, ".codex", "hooks.json"), "utf8"))).toMatchObject({
      model: "gpt-5",
      hooks: suite.payloads.codex
    });
    expect(JSON.parse(fs.readFileSync(path.join(projectRoot, ".qwen", "settings.local.json"), "utf8"))).toMatchObject({
      keep: true,
      hooks: { pre: [{ command: "old" }] }
    });
    expect(JSON.parse(fs.readFileSync(path.join(projectRoot, ".qwen", "settings.json"), "utf8"))).toMatchObject({
      hooks: suite.payloads.qwen
    });
    expect(JSON.parse(fs.readFileSync(path.join(projectRoot, ".qoder", "settings.json"), "utf8")).hooks).toEqual(suite.payloads.qoder);
    expect([appliedCodex.status, appliedQwen.status, appliedQoder.status]).toEqual(["current", "current", "current"]);

    const afterApply = listProjectHookState(db, project);
    expect(afterApply.tools.filter((tool) => tool.status === "current").map((tool) => tool.toolId).sort()).toEqual(["claude", "codex", "qoder", "qwen"]);

    const updatedSuite = updateHookHubSuite(db, suite.suiteId, {
      payloads: { ...suite.payloads, claude: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "npm run lint" }] }] } }
    });
    const unrelatedOnly = JSON.parse(fs.readFileSync(path.join(projectRoot, ".claude", "settings.json"), "utf8"));
    unrelatedOnly.model = "opus";
    fs.writeFileSync(path.join(projectRoot, ".claude", "settings.json"), JSON.stringify(unrelatedOnly, null, 2), "utf8");
    expect(listProjectHookState(db, project).tools.find((tool) => tool.toolId === "claude")).toMatchObject({ status: "outdated" });

    const drifted = JSON.parse(fs.readFileSync(path.join(projectRoot, ".claude", "settings.json"), "utf8"));
    drifted.hooks = { Stop: [{ command: "local-change" }] };
    fs.writeFileSync(path.join(projectRoot, ".claude", "settings.json"), JSON.stringify(drifted, null, 2), "utf8");
    const sync = syncHookHubSuiteToEnabledProjects(db, updatedSuite.suiteId);
    expect(sync.updated.map((item) => item.toolId).sort()).toEqual([]);
    expect(sync.skipped.find((item) => item.toolId === "claude")).toMatchObject({ status: "drifted" });

    applyHookHubSuiteToProject(db, project, "claude", updatedSuite.suiteId, { mode: "overwrite" });
    expect(listProjectHookState(db, project).tools.find((tool) => tool.toolId === "claude")).toMatchObject({ status: "current" });

    fs.rmSync(path.join(projectRoot, ".qoder", "settings.json"), { force: true });
    const missingSync = syncHookHubSuiteToEnabledProjects(db, updatedSuite.suiteId);
    expect(missingSync.updated.map((item) => item.toolId)).not.toContain("qoder");
    expect(missingSync.skipped.find((item) => item.toolId === "qoder")).toMatchObject({ status: "missing" });
    expect(fs.existsSync(path.join(projectRoot, ".qoder", "settings.json"))).toBe(false);

    const removed = removeProjectHookBinding(db, project, "qoder");
    expect(removed).toMatchObject({ removed: true, state: { status: "missing", binding: null } });
    db.close();
  });

  it("shares unmanaged hooks without rewriting project files and shows discovery-only tools", () => {
    directory = testDir("hookhub-share-discovery");
    const db = new AppDatabase(directory);
    const projectRoot = path.join(directory, "repo");
    fs.mkdirSync(path.join(projectRoot, ".claude"), { recursive: true });
    fs.mkdirSync(path.join(projectRoot, ".opencode", "plugins"), { recursive: true });
    fs.mkdirSync(path.join(projectRoot, ".github", "hooks"), { recursive: true });
    fs.writeFileSync(path.join(projectRoot, ".claude", "settings.json"), JSON.stringify({ hooks: { Stop: [{ command: "notify" }] } }, null, 2), "utf8");
    fs.writeFileSync(path.join(projectRoot, ".opencode", "plugins", "audit.ts"), "export default {}", "utf8");
    fs.writeFileSync(path.join(projectRoot, ".github", "hooks", "pre-commit.json"), "{}", "utf8");
    const before = fs.readFileSync(path.join(projectRoot, ".claude", "settings.json"), "utf8");
    const project = db.addProject(projectRoot).project;
    db.replaceProjectToolTargets(project.id, ["claude", "opencode", "copilot", "kilo"]);

    const shared = shareProjectHooksToHookHub(db, project, "claude", { name: "通知 hooks" });
    expect(shared.suite.payloads.claude).toEqual({ Stop: [{ command: "notify" }] });
    expect(fs.readFileSync(path.join(projectRoot, ".claude", "settings.json"), "utf8")).toBe(before);

    const state = listProjectHookState(db, project);
    expect(state.tools.find((tool) => tool.toolId === "opencode")).toMatchObject({
      status: "unsupported",
      supported: false
    });
    expect(state.tools.find((tool) => tool.toolId === "copilot")?.discovery).toContain(path.join(".github", "hooks", "pre-commit.json"));
    expect(state.tools.find((tool) => tool.toolId === "kilo")).toMatchObject({
      status: "unsupported",
      supported: false,
      reason: "尚未支持"
    });
    db.close();
  });
});
