import crypto from "node:crypto";
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppContext } from "../src/server/appContext.js";
import { createHttpApp } from "../src/server/http/app.js";
import { cleanup } from "./helpers.js";

vi.mock("../src/server/core/commandAvailability.js", () => ({
  commandAvailable: vi.fn(() => true)
}));

let directory: string | null = null;
let context: AppContext | null = null;
let serviceProcess: ChildProcess | null = null;
const originalPath = process.env.PATH;

afterEach(async () => {
  process.env.PATH = originalPath;
  if (serviceProcess?.exitCode === null) serviceProcess.kill();
  serviceProcess = null;
  context?.close();
  context = null;
  await new Promise((resolve) => setTimeout(resolve, 250));
  if (directory) cleanup(directory);
  directory = null;
});

describe("Project service start latency", () => {
  it.runIf(process.platform === "win32")("returns after dispatching Windows Terminal without synchronously waiting for its PID file", async () => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "project-service-start-latency-"));
    const projectRoot = path.join(directory, "repo");
    fs.copyFileSync(process.env.ComSpec ?? "C:\\Windows\\System32\\cmd.exe", path.join(directory, "wt.exe"));
    process.env.PATH = `${directory}${path.delimiter}${originalPath ?? ""}`;
    fs.mkdirSync(projectRoot, { recursive: true });
    fs.writeFileSync(
      path.join(projectRoot, "package.json"),
      JSON.stringify({ name: "latency-service", scripts: { dev: 'node -e "setInterval(() => {}, 1000)"' } })
    );

    context = new AppContext(directory);
    const app = await createHttpApp(context, { dev: false, serveClient: false });
    await request(app)
      .post("/api/projects")
      .send({ rootPath: projectRoot, includeSubdirectories: false })
      .expect(201);
    const listed = await request(app).get("/api/project-services").expect(200);
    const service = listed.body.services.find((candidate: { packageName: string }) => candidate.packageName === "latency-service");

    const startedAt = Date.now();
    const started = await request(app)
      .post(`/api/project-services/${encodeURIComponent(service.serviceId)}/start`)
      .send({});
    const elapsedMs = Date.now() - startedAt;

    expect(started.status, JSON.stringify(started.body)).toBe(200);
    expect(started.body).toMatchObject({
      alreadyRunning: false,
      service: { serviceId: service.serviceId, status: "running", pid: null }
    });
    expect(elapsedMs).toBeLessThan(500);

    serviceProcess = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });
    await new Promise<void>((resolve, reject) => {
      serviceProcess?.once("spawn", resolve);
      serviceProcess?.once("error", reject);
    });
    const markerHash = crypto.createHash("sha1").update(service.serviceId).digest("hex").slice(0, 16);
    fs.writeFileSync(path.join(directory, `project-service-${markerHash}.pid`), String(serviceProcess.pid));
    await new Promise((resolve) => setTimeout(resolve, 200));

    const refreshed = await request(app).get("/api/project-services").expect(200);
    expect(refreshed.body.services.find((candidate: { serviceId: string }) => candidate.serviceId === service.serviceId)).toMatchObject({
      status: "running",
      pid: serviceProcess.pid
    });
  });
});
