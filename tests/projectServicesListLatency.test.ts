import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, type ChildProcess } from "node:child_process";
import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { AppContext } from "../src/server/appContext.js";
import { createHttpApp } from "../src/server/http/app.js";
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

describe("Project service list latency", () => {
  it.runIf(process.platform === "win32")("does not adopt external Node processes while listing startable projects", async () => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "project-services-list-latency-"));
    const projectRoot = path.join(directory, "repo");
    const nextEntry = path.join(projectRoot, "node_modules", "next", "fake-next.js");
    fs.mkdirSync(path.dirname(nextEntry), { recursive: true });
    fs.writeFileSync(nextEntry, "setInterval(() => {}, 1000);\n");
    fs.writeFileSync(
      path.join(projectRoot, "package.json"),
      JSON.stringify({ name: "next-service", scripts: { dev: "next dev" } })
    );
    externalProcess = spawn(process.execPath, [nextEntry], { cwd: projectRoot, stdio: "ignore" });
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

    const listed = await request(app).get("/api/project-services").expect(200);

    expect(listed.body.services).toEqual([
      expect.objectContaining({ packageName: "next-service", status: "stopped", pid: null })
    ]);
  });
});
