import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { AppContext } from "../src/server/appContext.js";
import { createHttpApp } from "../src/server/http/app.js";
import { cleanup } from "./helpers.js";

let directory: string | null = null;
let context: AppContext | null = null;

afterEach(() => {
  context?.close();
  context = null;
  if (directory) cleanup(directory);
  directory = null;
});

describe("Project service list latency", () => {
  it.runIf(process.platform === "win32")("keeps external-process adoption bounded when no matching process exists", async () => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "project-services-list-latency-"));
    const projectRoot = path.join(directory, "repo");
    fs.mkdirSync(projectRoot, { recursive: true });
    fs.writeFileSync(
      path.join(projectRoot, "package.json"),
      JSON.stringify({ name: "next-service", scripts: { dev: "next dev" } })
    );

    context = new AppContext(directory);
    const app = await createHttpApp(context, { dev: false, serveClient: false });
    await request(app)
      .post("/api/projects")
      .send({ rootPath: projectRoot, includeSubdirectories: false })
      .expect(201);

    const startedAt = performance.now();
    const listed = await request(app).get("/api/project-services").expect(200);
    const durationMs = performance.now() - startedAt;

    expect(listed.body.services).toEqual([
      expect.objectContaining({ packageName: "next-service", status: "stopped", pid: null })
    ]);
    expect(durationMs).toBeLessThan(6000);
  });
});
