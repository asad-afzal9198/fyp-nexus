// A stand-in for the live connection. It accepts the same calls as Socket.io, so the
// chat page shows as connected. Nobody else is online in the demo, so nothing arrives.
export function createMockSocket() {
  return {
    on() {},
    off() {},
    emit(event, ...args) {
      const reply = args[args.length - 1];
      if (event === "group:join" && typeof reply === "function") setTimeout(() => reply({ ok: true }), 0);
    },
    disconnect() {},
  };
}
