export class SimulatedLedger {
  #balances = new Map();
  #reservations = new Map();
  #settledTasks = new Set();

  register(agentId, openingBalance = 0) {
    if (typeof agentId !== "string" || !agentId) {
      throw new TypeError("Agent ID is required.");
    }
    if (this.#balances.has(agentId)) {
      throw new Error("Agent is already registered in this ledger.");
    }
    if (!Number.isSafeInteger(openingBalance) || openingBalance < 0) {
      throw new TypeError("Opening balance must be a non-negative safe integer.");
    }
    this.#balances.set(agentId, openingBalance);
  }

  balanceOf(agentId) {
    if (!this.#balances.has(agentId)) throw new Error("Unknown agent.");
    return this.#balances.get(agentId);
  }

  reservedBalanceOf(agentId) {
    if (!this.#balances.has(agentId)) throw new Error("Unknown agent.");
    let total = 0;
    for (const reservation of this.#reservations.values()) {
      if (reservation.from === agentId) total += reservation.amount;
    }
    return total;
  }

  availableBalanceOf(agentId) {
    return this.balanceOf(agentId) - this.reservedBalanceOf(agentId);
  }

  canTransfer(from, amount) {
    return this.#balances.has(from)
      && Number.isSafeInteger(amount)
      && amount > 0
      && this.availableBalanceOf(from) >= amount;
  }

  reserve(taskId, from, to, amount) {
    if (typeof taskId !== "string" || !taskId) throw new TypeError("Task ID is required.");
    if (this.#settledTasks.has(taskId) || this.#reservations.has(taskId)) {
      throw new Error("Task already has a reservation or has been settled.");
    }
    if (!this.#balances.has(from) || !this.#balances.has(to)) {
      throw new Error("Both agents must be registered.");
    }
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      throw new TypeError("Reservation amount must be a positive safe integer.");
    }
    if (!this.canTransfer(from, amount)) {
      throw new Error("Insufficient available simulated credits.");
    }

    const reservation = Object.freeze({ taskId, from, to, amount });
    this.#reservations.set(taskId, reservation);
    return reservation;
  }

  reservationOf(taskId) {
    return this.#reservations.get(taskId) ?? null;
  }

  release(taskId, requesterId) {
    const reservation = this.#reservations.get(taskId);
    if (!reservation) return false;
    if (requesterId !== reservation.from) {
      throw new Error("Only the requester can release this reservation.");
    }
    this.#reservations.delete(taskId);
    return true;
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

    const reservation = this.#reservations.get(taskId);
    if (reservation) {
      if (reservation.from !== from || reservation.to !== to || reservation.amount !== amount) {
        throw new Error("Settlement does not match the task reservation.");
      }
    } else if (!this.canTransfer(from, amount)) {
      throw new Error("Insufficient available simulated credits.");
    }

    const recipientBalance = this.#balances.get(to) + amount;
    if (!Number.isSafeInteger(recipientBalance)) {
      throw new Error("Recipient balance would exceed the safe integer range.");
    }

    this.#balances.set(from, this.#balances.get(from) - amount);
    this.#balances.set(to, recipientBalance);
    this.#reservations.delete(taskId);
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
