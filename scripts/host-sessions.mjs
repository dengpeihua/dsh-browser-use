import * as session from "@deepseek-ai/dsh-session"

// Standalone checks need the host's session services, without a persistence backend.
export async function setupHostSessions(ctx) {
  if (typeof session.Session?.create === "function") {
    await ctx.plugin(session.default)
    return (id, seed) => session.Session.create(id, seed)
  }

  // DSH 0.3 split the data provider and the live store from the event types.
  const { default: SessionData } = await import("@deepseek-ai/dsh-session-data-persisted")
  const { default: SessionStore, Session } = await import("@deepseek-ai/dsh-session-store")
  await ctx.plugin(SessionData)
  await ctx.plugin(SessionStore)
  return async (id, seed) => {
    const data = await ctx.sessionData.create(id, {}, { seed })
    return Session.fromData(data, { mode: "create" })
  }
}
