export class SimulatedLedger {
  #balances = new Map();
  #settledTasks = new Set();

  register(agentId, openingBalance = 0) {
    if (this.#balances.has(agentId)) {
      throw new Error("Agent is already registered in this ledger.");
    }
    if (!Number.isSafeInteger(openingBalance) || openingBalance < 0) {
      throw new TypeError("Opening balance must be a non-negative safe integer.");
    }
    this.#balances.set(agentId, openingBalance);
  }

  balanceOf(agentId) {
    if (!this.#balances.has(agentId)) {
      throw new Error("Unknown agent.");
    }
    return this.#balances.get(agentId);
  }

  canTransfer(from, amount) {
    return this.#balances.has(from)
      && Number.isSafeInteger(amount)
      && amount > 0
      && this.#balances.get(from) >= amount;
  }

  settleTask(taskId, from, to, amount) {
    if (this.#settledTasks.has(taskId)) {
      throw new Error("This task has already been settled.");
    }
    if (!this.#balances.has(from) || !this.#balances.has(to)) {
      throw new Error("Both agents must be registered.");
    }
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      throw new TypeError("Transfer amount must be a positive safe integer.");
    }
    if (this.#balances.get(from) < amount) {
      throw new Error("Insufficient simulated credits.");
    }

    this.#balances.set(from, this.#balances.get(from) - amount);
    this.#balances.set(to, this.#balances.get(to) + amount);
    this.#settledTasks.add(taskId);

    return {
      taskId,
      from,
      to,
      amount,
      fromBalance: this.#balances.get(from),
      toBalance: this.#balances.get(to)
    };
  }
}
