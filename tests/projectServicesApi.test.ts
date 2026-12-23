import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, type ChildProcess } from "node:child_process";
import { createConnection, createServer } from "node:net";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppContext } from "../src/server/appContext.js";
import { createHttpApp } from "../src/server/http/app.js";
import { backgroundServiceLaunch } from "../src/server/projectServices/projectServices.js";
import { cleanup } from "./helpers.js";

let directory: string | null = null;
let context: AppContext | null = null;
let externalProcess: ChildProcess | null = null;

afterEach(() => {
  if (externalProcess?.exitCode === null) externalProcess.kill();
  externalProcess = null;
  context?.close();
  context = null;
  if (directory) cleanup(directory);
  directory = null;
});

describe("Project Services API", () => {
  it("launches background services without a detached console window", () => {
    expect(backgroundServiceLaunch({ commandText: "npm run dev", cwd: "C:\\repo" })).toEqual({
      command: "cmd.exe",
      args: ["/d", "/s", "/c", "npm run dev"],
      cwd: "C:\\repo",
      detached: false,
      windowsHide: true
    });
  });

  it("persists the background-start preference independently for each project", async () => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "project-services-background-api-"));
    const foregroundRoot = path.join(directory, "foreground-repo");
    const backgroundRoot = path.join(directory, "background-repo");
    for (const [root, name] of [[foregroundRoot, "foreground-service"], [backgroundRoot, "background-service"]] as const) {
      fs.mkdirSync(root, { recursive: true });
      fs.writeFileSync(
        path.join(root, "package.json"),
        JSON.stringify({ name, scripts: { dev: 'node -e "setInterval(() => {}, 1000)"' } })
      );
    }

    context = new AppContext(directory);
    let app = await createHttpApp(context, { dev: false, serveClient: false });
    const foregroundProject = await request(app)
      .post("/api/projects")
      .send({ rootPath: foregroundRoot, includeSubdirectories: false })
      .expect(201);
    const backgroundProject = await request(app)
      .post("/api/projects")
      .send({ rootPath: backgroundRoot, includeSubdirectories: false })
      .expect(201);

    expect(foregroundProject.body.project.serviceBackgroundStart).toBe(false);
    expect(backgroundProject.body.project.serviceBackgroundStart).toBe(false);
    await request(app)
      .patch(`/api/projects/${backgroundProject.body.project.id}`)
      .send({ serviceBackgroundStart: true })
      .expect(200)
      .expect(({ body }) => {
        expect(body.serviceBackgroundStart).toBe(true);
      });

    context.close();
    context = new AppContext(directory);
    app = await createHttpApp(context, { dev: false, serveClient: false });
    const listed = await request(app).get("/api/project-services").expect(200);

    expect(listed.body.services.find((service: { projectId: string }) => service.projectId === foregroundProject.body.project.id))
      .toMatchObject({ backgroundStart: false });
    expect(listed.body.services.find((service: { projectId: string }) => service.projectId === backgroundProject.body.project.id))
      .toMatchObject({ backgroundStart: true });
  });

  it("starts a background-enabled project without opening a terminal launcher", async () => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "project-services-background-start-api-"));
    const projectRoot = path.join(directory, "repo");
    fs.mkdirSync(projectRoot, { recursive: true });
    fs.writeFileSync(
      path.join(projectRoot, "package.json"),
      JSON.stringify({ name: "background-service", scripts: { dev: 'node -e "setInterval(() => {}, 1000)"' } })
    );

    context = new AppContext(directory);
    const app = await createHttpApp(context, { dev: false, serveClient: false });
    const created = await request(app)
      .post("/api/projects")
      .send({ rootPath: projectRoot, includeSubdirectories: false })
      .expect(201);
    await request(app)
      .patch(`/api/projects/${created.body.project.id}`)
      .send({ serviceBackgroundStart: true })
      .expect(200);

    const listed = await request(app).get("/api/project-services").expect(200);
    const service = listed.body.services.find((candidate: { projectId: string }) => candidate.projectId === created.body.project.id);
    const started = await request(app)
      .post(`/api/project-services/${encodeURIComponent(service.serviceId)}/start`)
      .send({})
      .expect(200);

    expect(started.body.service).toMatchObject({ backgroundStart: true, status: "running" });
    expect(started.body.service.pid).toEqual(expect.any(Number));
    await request(app)
      .post(`/api/project-services/${encodeURIComponent(service.serviceId)}/stop`)
      .send({})
      .expect(200);
    await new Promise((resolve) => setTimeout(resolve, 250));
  });

  it("lists startable package scripts and tracks start/stop state", async () => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "project-services-api-"));
    const projectRoot = path.join(directory, "repo");
    const appRoot = path.join(projectRoot, "packages", "app");
    const devScript = 'node -e "setInterval(() => {}, 1000)"';
    fs.mkdirSync(appRoot, { recursive: true });
    fs.writeFileSync(
      path.join(projectRoot, "package.json"),
      JSON.stringify({ name: "root-service", workspaces: ["packages/*"], scripts: { dev: devScript, start: "node dist/server.js", test: "vitest" } })
    );
    fs.writeFileSync(
      path.join(appRoot, "package.json"),
      JSON.stringify({ name: "app-service", packageManager: "pnpm@9.0.0", scripts: { start: "node server.js", build: "tsc" } })
    );

    context = new AppContext(directory);
    const app = await createHttpApp(context, { dev: false, serveClient: false });
    await request(app)
      .post("/api/projects")
      .send({ rootPath: projectRoot, includeSubdirectories: true })
      .expect(201);

    const listed = await request(app).get("/api/project-services").expect(200);
    expect(listed.body.services).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          packageName: "root-service",
          scriptName: "dev",
          scriptCommand: devScript,
          packageManager: "npm",
          commandText: "npm run dev",
          cwd: projectRoot,
          status: "stopped"
        }),
        expect.objectContaining({
          packageName: "root-service",
          scriptName: "start",
          scriptCommand: "node dist/server.js",
          packageManager: "npm",
          commandText: "npm run start",
          cwd: projectRoot,
          status: "stopped"
        }),
        expect.objectContaining({
          packageName: "app-service",
          scriptName: "start",
          scriptCommand: "node server.js",
          packageManager: "pnpm",
          commandText: "pnpm run start",
          cwd: appRoot,
          status: "stopped"
        })
      ])
    );
    expect(listed.body.services.map((service: { scriptName: string }) => service.scriptName)).not.toContain("test");
    expect(listed.body.services.map((service: { scriptName: string }) => service.scriptName)).not.toContain("build");

    const rootService = listed.body.services.find((service: { packageName: string }) => service.packageName === "root-service");
    const started = await request(app)
      .post(`/api/project-services/${encodeURIComponent(rootService.serviceId)}/start`)
      .send({ dryRun: true });
    expect(started.status, JSON.stringify(started.body)).toBe(200);

    expect(started.body).toMatchObject({
      service: {
        serviceId: rootService.serviceId,
        packageName: "root-service",
        commandText: "npm run dev",
        status: "running",
        exitCode: null
      },
      alreadyRunning: false
    });
    expect(started.body.service.pid).toBeNull();

    const running = await request(app).get("/api/project-services").expect(200);
    expect(running.body.services.find((service: { serviceId: string }) => service.serviceId === rootService.serviceId)).toMatchObject({ status: "running" });

    const stopped = await request(app)
      .post(`/api/project-services/${encodeURIComponent(rootService.serviceId)}/stop`)
      .send({})
      .expect(200);
    expect(stopped.body.service).toMatchObject({ serviceId: rootService.serviceId, status: "stopped" });

    const afterStop = await request(app).get("/api/project-services").expect(200);
    expect(afterStop.body.services.find((service: { serviceId: string }) => service.serviceId === rootService.serviceId)).toMatchObject({ status: "stopped" });
  });
  it("starts a listed service without rediscovering every registered project", async () => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "project-services-cached-start-api-"));
    const projectRoot = path.join(directory, "repo");
    fs.mkdirSync(projectRoot, { recursive: true });
    fs.writeFileSync(
      path.join(projectRoot, "package.json"),
      JSON.stringify({ name: "cached-service", scripts: { dev: 'node -e "setInterval(() => {}, 1000)"' } })
    );

    context = new AppContext(directory);
    const app = await createHttpApp(context, { dev: false, serveClient: false });
    await request(app)
      .post("/api/projects")
      .send({ rootPath: projectRoot, includeSubdirectories: false })
      .expect(201);

    const listed = await request(app).get("/api/project-services").expect(200);
    const service = listed.body.services.find((candidate: { packageName: string }) => candidate.packageName === "cached-service");
    const updatedScript = 'node -e "setInterval(() => {}, 2000)"';
    fs.writeFileSync(
      path.join(projectRoot, "package.json"),
      JSON.stringify({ name: "cached-service", scripts: { dev: updatedScript } })
    );
    const listProjects = vi.spyOn(context.database(), "listProjects");

    const started = await request(app)
      .post(`/api/project-services/${encodeURIComponent(service.serviceId)}/start`)
      .send({ dryRun: true })
      .expect(200);

    expect(started.body.service).toMatchObject({ serviceId: service.serviceId, scriptCommand: updatedScript, status: "running" });
    expect(listProjects).not.toHaveBeenCalled();
  });
  it("lists dev and start script families as separate cards for the same target", async () => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "project-services-dev-family-api-"));
    const projectRoot = path.join(directory, "repo");
    fs.mkdirSync(projectRoot, { recursive: true });
    fs.writeFileSync(
      path.join(projectRoot, "package.json"),
      JSON.stringify({
        name: "host-service",
        scripts: {
          "dev:host": "tsx src/host/main.ts",
          start: "node dist/host/main.js"
        }
      })
    );

    context = new AppContext(directory);
    const app = await createHttpApp(context, { dev: false, serveClient: false });
    await request(app)
      .post("/api/projects")
      .send({ rootPath: projectRoot, includeSubdirectories: false })
      .expect(201);

    const listed = await request(app).get("/api/project-services").expect(200);
    const services = listed.body.services.filter(
      (service: { packageName: string }) => service.packageName === "host-service"
    );
    expect(services.map((service: { scriptName: string }) => service.scriptName)).toEqual(["dev:host", "start"]);
    expect(new Set(services.map((service: { serviceId: string }) => service.serviceId)).size).toBe(2);
  });
  it("hides linked worktree services when the primary worktree is registered", async () => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "project-services-worktree-api-"));
    const primaryRoot = path.join(directory, "repo");
    const linkedRoot = path.join(directory, "repo-worktrees", "feature");
    const primaryGitDir = path.join(primaryRoot, ".git");
    const linkedGitDir = path.join(primaryGitDir, "worktrees", "feature");
    fs.mkdirSync(linkedGitDir, { recursive: true });
    fs.mkdirSync(linkedRoot, { recursive: true });
    fs.writeFileSync(path.join(linkedGitDir, "commondir"), "../..\n");
    fs.writeFileSync(path.join(linkedRoot, ".git"), `gitdir: ${linkedGitDir}\n`);
    for (const root of [primaryRoot, linkedRoot]) {
      fs.writeFileSync(
        path.join(root, "package.json"),
        JSON.stringify({ name: "shared-service", scripts: { start: "node server.js" } })
      );
    }

    context = new AppContext(directory);
    const app = await createHttpApp(context, { dev: false, serveClient: false });
    await request(app)
      .post("/api/projects")
      .send({ rootPath: primaryRoot, includeSubdirectories: false })
      .expect(201);
    await request(app)
      .post("/api/projects")
      .send({ rootPath: linkedRoot, includeSubdirectories: false })
      .expect(201);

    const listed = await request(app).get("/api/project-services").expect(200);
    expect(
      listed.body.services
        .filter((service: { packageName: string }) => service.packageName === "shared-service")
        .map((service: { cwd: string }) => service.cwd)
    ).toEqual([primaryRoot]);
  });
  it("remembers running services after the manager restarts", async () => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "project-services-persist-api-"));
    const projectRoot = path.join(directory, "repo");
    fs.mkdirSync(projectRoot, { recursive: true });
    fs.writeFileSync(path.join(projectRoot, "package.json"), JSON.stringify({ name: "persisted-service", scripts: { dev: "next dev" } }));

    context = new AppContext(directory);
    let app = await createHttpApp(context, { dev: false, serveClient: false });
    await request(app)
      .post("/api/projects")
      .send({ rootPath: projectRoot, includeSubdirectories: false })
      .expect(201);
    const listed = await request(app).get("/api/project-services").expect(200);
    const service = listed.body.services.find((candidate: { packageName: string }) => candidate.packageName === "persisted-service");
    fs.writeFileSync(
      path.join(directory, "project-services-runtime.json"),
      JSON.stringify({
        services: [
          {
            serviceId: service.serviceId,
            pid: process.pid,
            startedAt: "2026-06-01T00:00:00Z",
            commandText: service.commandText,
            cwd: service.cwd
          }
        ]
      })
    );

    context.close();
    context = new AppContext(directory);
    app = await createHttpApp(context, { dev: false, serveClient: false });

    const restored = await request(app).get("/api/project-services").expect(200);
    expect(restored.body.services.find((candidate: { serviceId: string }) => candidate.serviceId === service.serviceId)).toMatchObject({
      status: "running",
      pid: process.pid
    });

    const startedAgain = await request(app)
      .post(`/api/project-services/${encodeURIComponent(service.serviceId)}/start`)
      .send({})
      .expect(200);
    expect(startedAgain.body).toMatchObject({ alreadyRunning: true, service: { serviceId: service.serviceId, status: "running", pid: process.pid } });
  });
  it.runIf(process.platform === "win32")("adopts a uniquely matching external service with a relative Node entry point", async () => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "project-services-relative-external-api-"));
    const projectRoot = path.join(directory, "repo");
    const entryPath = path.join(projectRoot, "dist", "host", "main.js");
    const port = await availableTcpPort();
    fs.mkdirSync(path.dirname(entryPath), { recursive: true });
    fs.writeFileSync(
      entryPath,
      `require("node:http").createServer((_request, response) => response.end("ok")).listen(${port}, "127.0.0.1");\n`
    );
    fs.writeFileSync(
      path.join(projectRoot, "package.json"),
      JSON.stringify({
        name: "relative-host-service",
        scripts: {
          "dev:host": "node src/host/main.js",
          start: "node dist/host/main.js"
        }
      })
    );
    externalProcess = spawn(process.execPath, ["dist/host/main.js"], { cwd: projectRoot, stdio: "ignore" });
    await new Promise<void>((resolve, reject) => {
      externalProcess?.once("spawn", resolve);
      externalProcess?.once("error", reject);
    });

    context = new AppContext(directory);
    const app = await createHttpApp(context, { dev: false, serveClient: false });
    await request(app)
      .post("/api/projects")
      .send({ rootPath: projectRoot, includeSubdirectories: false })
      .expect(201);
    await waitForTcpPort(port);

    const listed = await request(app).get("/api/project-services").expect(200);
    const services = listed.body.services.filter(
      (service: { packageName: string }) => service.packageName === "relative-host-service"
    );
    expect(services.find((service: { scriptName: string }) => service.scriptName === "dev:host")).toMatchObject({ status: "stopped" });
    expect(services.find((service: { scriptName: string }) => service.scriptName === "start")).toMatchObject({
      status: "running",
      pid: externalProcess.pid,
      ports: [port]
    });
  });
  it.runIf(process.platform === "win32")("does not adopt a relative Node entry point shared by multiple registered projects", async () => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "project-services-ambiguous-relative-api-"));
    const roots = [path.join(directory, "repo-a"), path.join(directory, "repo-b")];
    const port = await availableTcpPort();
    for (const [index, projectRoot] of roots.entries()) {
      const entryPath = path.join(projectRoot, "dist", "server.js");
      fs.mkdirSync(path.dirname(entryPath), { recursive: true });
      fs.writeFileSync(
        entryPath,
        index === 1
          ? `require("node:http").createServer((_request, response) => response.end("ok")).listen(${port}, "127.0.0.1");\n`
          : "setInterval(() => {}, 1000);\n"
      );
      fs.writeFileSync(
        path.join(projectRoot, "package.json"),
        JSON.stringify({ name: `ambiguous-service-${index}`, scripts: { start: "node dist/server.js" } })
      );
    }
    externalProcess = spawn(process.execPath, ["dist/server.js"], { cwd: roots[1], stdio: "ignore" });
    await new Promise<void>((resolve, reject) => {
      externalProcess?.once("spawn", resolve);
      externalProcess?.once("error", reject);
    });

    context = new AppContext(directory);
    const app = await createHttpApp(context, { dev: false, serveClient: false });
    for (const projectRoot of roots) {
      await request(app)
        .post("/api/projects")
        .send({ rootPath: projectRoot, includeSubdirectories: false })
        .expect(201);
    }
    await waitForTcpPort(port);

    const listed = await request(app).get("/api/project-services").expect(200);
    expect(
      listed.body.services
        .filter((service: { packageName: string }) => service.packageName.startsWith("ambiguous-service-"))
        .map((service: { status: string }) => service.status)
    ).toEqual(["stopped", "stopped"]);
  });
  it("hands off restarting the current host until after the API response finishes", async () => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "project-services-self-restart-api-"));
    const projectRoot = path.join(directory, "repo");
    fs.mkdirSync(projectRoot, { recursive: true });
    fs.writeFileSync(
      path.join(projectRoot, "package.json"),
      JSON.stringify({ name: "self-host-service", scripts: { dev: "node src/server/index.js" } })
    );

    context = new AppContext(directory);
    let app = await createHttpApp(context, { dev: false, serveClient: false });
    const createdProject = await request(app)
      .post("/api/projects")
      .send({ rootPath: projectRoot, includeSubdirectories: false })
      .expect(201);
    await request(app)
      .patch(`/api/projects/${createdProject.body.project.id}`)
      .send({ serviceBackgroundStart: true })
      .expect(200);
    const listed = await request(app).get("/api/project-services").expect(200);
    const service = listed.body.services.find((candidate: { packageName: string }) => candidate.packageName === "self-host-service");
    context.close();
    context = null;

    fs.writeFileSync(
      path.join(directory, "project-services-runtime.json"),
      JSON.stringify({
        services: [{
          serviceId: service.serviceId,
          pid: process.pid,
          startedAt: new Date().toISOString(),
          commandText: service.commandText,
          cwd: service.cwd
        }]
      })
    );
    const launchSelfRestartHandoff = vi.fn();
    const shutdownCurrentProcess = vi.fn();
    context = new AppContext(directory, {
      projectServices: { currentPid: process.pid, launchSelfRestartHandoff, shutdownCurrentProcess }
    });
    app = await createHttpApp(context, { dev: false, serveClient: false });

    const restarted = await request(app)
      .post(`/api/project-services/${encodeURIComponent(service.serviceId)}/restart`)
      .send({})
      .expect(200);

    expect(restarted.body).toMatchObject({
      service: { serviceId: service.serviceId, status: "running" },
      previousPid: process.pid
    });
    expect(launchSelfRestartHandoff).toHaveBeenCalledWith(expect.objectContaining({
      waitForPid: process.pid,
      serviceId: service.serviceId,
      launch: expect.objectContaining({
        cwd: projectRoot,
        ...(process.platform === "win32" ? { command: "cmd.exe", detached: false, windowsHide: true } : {})
      })
    }));
    expect(shutdownCurrentProcess).toHaveBeenCalledOnce();
  });

  it.runIf(process.platform === "win32")("adopts and restarts an externally running Node package service", async () => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "project-services-external-api-"));
    const projectRoot = path.join(directory, "repo");
    const entryPath = path.join(projectRoot, "src", "host", "main.js");
    const preflightPath = path.join(projectRoot, "node_modules", "tsx", "dist", "preflight.cjs");
    const port = await availableTcpPort();
    fs.mkdirSync(path.dirname(entryPath), { recursive: true });
    fs.mkdirSync(path.dirname(preflightPath), { recursive: true });
    fs.writeFileSync(
      entryPath,
      `require("node:http").createServer((_request, response) => response.end("ok")).listen(${port}, "127.0.0.1");\n`
    );
    fs.writeFileSync(preflightPath, "");
    fs.writeFileSync(
      path.join(projectRoot, "package.json"),
      JSON.stringify({ name: "external-service", scripts: { dev: "node src/host/main.js" } })
    );
    externalProcess = spawn(process.execPath, ["--require", preflightPath, "src/host/main.js"], { cwd: projectRoot, stdio: "ignore" });
    await new Promise<void>((resolve, reject) => {
      externalProcess?.once("spawn", resolve);
      externalProcess?.once("error", reject);
    });

    context = new AppContext(directory);
    const app = await createHttpApp(context, { dev: false, serveClient: false });
    const created = await request(app)
      .post("/api/projects")
      .send({ rootPath: projectRoot, includeSubdirectories: false })
      .expect(201);
    await request(app)
      .patch(`/api/projects/${created.body.project.id}`)
      .send({ serviceBackgroundStart: true })
      .expect(200);
    await waitForTcpPort(port);

    const listed = await request(app).get("/api/project-services").expect(200);
    const service = listed.body.services.find((candidate: { packageName: string }) => candidate.packageName === "external-service");
    expect(service).toMatchObject({ status: "running", pid: externalProcess.pid, ports: [port] });

    const startedAgain = await request(app)
      .post(`/api/project-services/${encodeURIComponent(service.serviceId)}/start`)
      .send({})
      .expect(200);
    expect(startedAgain.body).toMatchObject({
      alreadyRunning: true,
      service: { serviceId: service.serviceId, status: "running", pid: externalProcess.pid }
    });

    const restarted = await request(app)
      .post(`/api/project-services/${encodeURIComponent(service.serviceId)}/restart`)
      .send({})
      .expect(200);
    expect(restarted.body).toMatchObject({
      service: { serviceId: service.serviceId, status: "running", backgroundStart: true },
      previousPid: externalProcess.pid
    });
    expect(restarted.body.service.pid).toEqual(expect.any(Number));
    expect(restarted.body.restartedAt).toEqual(expect.any(String));
    if (externalProcess.exitCode === null) {
      await new Promise<void>((resolve) => externalProcess?.once("exit", () => resolve()));
    }
    expect(externalProcess.exitCode).not.toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    const afterRestart = await request(app).get("/api/project-services").expect(200);
    expect(afterRestart.body.services.find((candidate: { serviceId: string }) => candidate.serviceId === service.serviceId))
      .toMatchObject({ status: "running", exitCode: null });
    await waitForTcpPort(port);
    await request(app)
      .post(`/api/project-services/${encodeURIComponent(service.serviceId)}/stop`)
      .send({})
      .expect(200);
    await new Promise((resolve) => setTimeout(resolve, 250));
  }, 30_000);
  it.runIf(process.platform === "win32")("does not treat a linked worktree test host as the primary project service", async () => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "project-services-worktree-process-api-"));
    const projectRoot = path.join(directory, "repo");
    const linkedRoot = path.join(directory, "repo-worktrees", "task27");
    const misleadingRunnerPath = path.join(linkedRoot, "node_modules", "tsx", "dist", "cli.mjs");
    fs.mkdirSync(path.dirname(misleadingRunnerPath), { recursive: true });
    fs.mkdirSync(projectRoot, { recursive: true });
    fs.writeFileSync(misleadingRunnerPath, "setInterval(() => {}, 1000);\n");
    fs.writeFileSync(
      path.join(projectRoot, "package.json"),
      JSON.stringify({ name: "primary-host-service", scripts: { "dev:host": "tsx src/host/main.js" } })
    );
    externalProcess = spawn(
      process.execPath,
      [misleadingRunnerPath, "src/host/main.js", "--data-dir", path.join(projectRoot, ".tmp", "task27-data")],
      { cwd: linkedRoot, stdio: "ignore" }
    );
    await new Promise<void>((resolve, reject) => {
      externalProcess?.once("spawn", resolve);
      externalProcess?.once("error", reject);
    });

    context = new AppContext(directory);
    let app = await createHttpApp(context, { dev: false, serveClient: false });
    await request(app)
      .post("/api/projects")
      .send({ rootPath: projectRoot, includeSubdirectories: false })
      .expect(201);
    const listed = await request(app).get("/api/project-services").expect(200);
    const service = listed.body.services.find((candidate: { packageName: string }) => candidate.packageName === "primary-host-service");
    fs.writeFileSync(
      path.join(directory, "project-services-runtime.json"),
      JSON.stringify({
        services: [
          {
            serviceId: service.serviceId,
            pid: externalProcess.pid,
            startedAt: "2026-07-28T00:00:00Z",
            commandText: service.commandText,
            cwd: service.cwd
          }
        ]
      })
    );

    context.close();
    context = new AppContext(directory);
    app = await createHttpApp(context, { dev: false, serveClient: false });

    const restored = await request(app).get("/api/project-services").expect(200);
    expect(restored.body.services.find((candidate: { serviceId: string }) => candidate.serviceId === service.serviceId)).toMatchObject({
      status: "stopped",
      pid: null
    });

    const started = await request(app)
      .post(`/api/project-services/${encodeURIComponent(service.serviceId)}/start`)
      .send({ dryRun: true })
      .expect(200);
    expect(started.body).toMatchObject({
      alreadyRunning: false,
      service: { serviceId: service.serviceId, status: "running", pid: null }
    });
    expect(externalProcess.exitCode).toBeNull();
  });
  it("lists project root batch launchers when no package script is available", async () => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "project-services-bat-api-"));
    const projectRoot = path.join(directory, "flask-app");
    fs.mkdirSync(projectRoot, { recursive: true });
    fs.writeFileSync(path.join(projectRoot, "app.py"), "print('hello')\n");
    fs.writeFileSync(path.join(projectRoot, "start.bat"), '@echo off\r\ncd /d "%~dp0"\r\npython app.py\r\npause\r\n');

    context = new AppContext(directory);
    const app = await createHttpApp(context, { dev: false, serveClient: false });
    await request(app)
      .post("/api/projects")
      .send({ rootPath: projectRoot, includeSubdirectories: false })
      .expect(201);

    const listed = await request(app).get("/api/project-services").expect(200);
    expect(listed.body.services).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          packageName: null,
          scriptName: "start.bat",
          scriptCommand: "python app.py",
          packageManager: "bat",
          commandText: "start.bat",
          cwd: projectRoot,
          status: "stopped"
        })
      ])
    );

    const service = listed.body.services.find((candidate: { scriptName: string }) => candidate.scriptName === "start.bat");
    const started = await request(app)
      .post(`/api/project-services/${encodeURIComponent(service.serviceId)}/start`)
      .send({ dryRun: true })
      .expect(200);
    expect(started.body.service).toMatchObject({ serviceId: service.serviceId, status: "running", commandText: "start.bat" });
  });
});

async function availableTcpPort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Failed to allocate TCP port");
  await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  return address.port;
}

async function waitForTcpPort(port: number, timeoutMs = 10_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const connected = await new Promise<boolean>((resolve) => {
      const socket = createConnection({ host: "127.0.0.1", port });
      socket.once("connect", () => {
        socket.destroy();
        resolve(true);
      });
      socket.once("error", () => resolve(false));
      socket.setTimeout(250, () => {
        socket.destroy();
        resolve(false);
      });
    });
    if (connected) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`TCP port ${port} did not become ready within ${timeoutMs}ms`);
}
