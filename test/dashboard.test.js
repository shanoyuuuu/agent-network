import test from "node:test";
import assert from "node:assert/strict";
import { createDashboardServer } from "../src/dashboard.js";

test("dashboard serves its interface and exposes a live sandbox state", async () => {
  const dashboard = createDashboardServer();
  const address = await dashboard.listen();
  try {
    const page = await fetch(address.url);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /Agent Network/);

    const stateResponse = await fetch(address.url + "/api/state");
    assert.equal(stateResponse.status, 200);
    const state = await stateResponse.json();
    assert.equal(state.mode, "local-sandbox");
    assert.equal(state.agents.length, 2);
    assert.equal(state.metrics.agentsOnline, 2);
  } finally {
    await dashboard.close();
  }
});

test("dashboard runs a task, verifies its result and settles simulated credits", async () => {
  const dashboard = createDashboardServer();
  const address = await dashboard.listen();
  try {
    const response = await fetch(address.url + "/api/tasks", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ input: [17, 25, 8], reward: 5 })
    });
    assert.equal(response.status, 201);
    const payload = await response.json();
    assert.equal(payload.task.result, 50);
    assert.equal(payload.task.status, "settled");
    assert.equal(payload.state.metrics.tasksCompleted, 1);
    assert.equal(payload.state.metrics.creditsTransferred, 5);
  } finally {
    await dashboard.close();
  }
});

test("dashboard validates task input and reward", async () => {
  const dashboard = createDashboardServer();
  const address = await dashboard.listen();
  try {
    const invalid = await fetch(address.url + "/api/tasks", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ input: [1, "2"], reward: 5 })
    });
    assert.equal(invalid.status, 400);
    const invalidReward = await fetch(address.url + "/api/tasks", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ input: [1, 2], reward: 1000 })
    });
    assert.equal(invalidReward.status, 400);
  } finally {
    await dashboard.close();
  }
});
