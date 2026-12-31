var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// extract.js
var MODEL = "@cf/google/gemma-4-26b-a4b-it";
var DAYS = ["\uC6D4", "\uD654", "\uC218", "\uBAA9", "\uAE08"];
var PROMPT = `\uB108\uB294 \uCD08\uB4F1\uD559\uAD50 \uD559\uAE09 \uC2DC\uAC04\uD45C\uB97C \uC62E\uACA8 \uC801\uB294 \uB3C4\uC6B0\uBBF8\uC57C.
\uC8FC\uC5B4\uC9C4 \uC790\uB8CC\uC5D0 \uC788\uB294 \uC8FC\uAC04 \uC2DC\uAC04\uD45C\uB97C \uC544\uB798 JSON \uBAA8\uC591\uC73C\uB85C\uB9CC \uB2F5\uD574. \uC124\uBA85\uC740 \uC4F0\uC9C0 \uB9C8.
{"rows":[{"label":"1\uAD50\uC2DC","time":"09:00~09:40","cells":["\uC6D4 \uACFC\uBAA9","\uD654 \uACFC\uBAA9","\uC218 \uACFC\uBAA9","\uBAA9 \uACFC\uBAA9","\uAE08 \uACFC\uBAA9"]}]}
\uADDC\uCE59: cells \uB294 \uBC18\uB4DC\uC2DC 5\uCE78(\uC6D4~\uAE08). \uBE48\uCE78\uC740 "". \uC2DC\uAC04\uC774 \uC548 \uC801\uD600 \uC788\uC73C\uBA74 time \uC740 "". \uC810\uC2EC\uC2DC\uAC04 \uC904\uC774 \uC788\uC73C\uBA74 \uADF8\uB300\uB85C \uD55C \uC904\uB85C.
\uD569\uCCD0\uC9C4 \uCE78\uC740 \uD574\uB2F9\uD558\uB294 \uBAA8\uB4E0 \uCE78\uC5D0 \uAC19\uC740 \uACFC\uBAA9\uC744 \uC368. \uC790\uB8CC\uC5D0 \uC5C6\uB294 \uAC83\uC740 \uC9C0\uC5B4\uB0B4\uC9C0 \uB9C8. \uC2DC\uAC04\uD45C\uAC00 \uC5C6\uC73C\uBA74 {"rows":[]}.`;
var clean = /* @__PURE__ */ __name((value, max) => String(value ?? "").trim().slice(0, max), "clean");
function cleanRows(list) {
  return (Array.isArray(list) ? list : []).slice(0, 12).map((row) => ({
    label: clean(row?.label, 20),
    time: clean(row?.time, 20),
    cells: DAYS.map((_, i) => clean(row?.cells?.[i], 30))
  }));
}
__name(cleanRows, "cleanRows");
function parseTimetable(text) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("AI\uAC00 \uD45C \uBAA8\uC591\uC73C\uB85C \uB2F5\uD558\uC9C0 \uC54A\uC558\uC5B4\uC694. \uB2E4\uC2DC \uD574 \uC8FC\uC138\uC694.");
  let data;
  try {
    data = JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new Error("AI \uB2F5\uC744 \uC77D\uC9C0 \uBABB\uD588\uC5B4\uC694. \uB2E4\uC2DC \uD574 \uC8FC\uC138\uC694.");
  }
  const rows = cleanRows(data.rows);
  if (!rows.length) throw new Error("\uC2DC\uAC04\uD45C\uB97C \uCC3E\uC9C0 \uBABB\uD588\uC5B4\uC694. \uB354 \uB610\uB837\uD55C \uC0AC\uC9C4\uC73C\uB85C \uD574 \uC8FC\uC138\uC694.");
  return { rows };
}
__name(parseTimetable, "parseTimetable");
async function ask(ai, content) {
  const result = await ai.run(MODEL, {
    messages: [{ role: "user", content }],
    max_completion_tokens: 3e3,
    temperature: 0,
    chat_template_kwargs: { enable_thinking: false }
  });
  return result?.choices?.[0]?.message?.content ?? result?.response ?? "";
}
__name(ask, "ask");
async function extract(ai, input) {
  if (input.image) {
    return parseTimetable(await ask(ai, [{ type: "text", text: PROMPT }, { type: "image_url", image_url: { url: input.image } }]));
  }
  const converted = await ai.toMarkdown({ name: input.name, blob: input.file });
  if (converted.format === "error" || !converted.data?.trim()) throw new Error("\uD30C\uC77C\uC5D0\uC11C \uAE00\uC744 \uC77D\uC9C0 \uBABB\uD588\uC5B4\uC694. \uD654\uBA74\uC744 \uCEA1\uCC98\uD574\uC11C \uC0AC\uC9C4\uC73C\uB85C \uC62C\uB824 \uC8FC\uC138\uC694.");
  return parseTimetable(await ask(ai, `${PROMPT}

\uC790\uB8CC:
${converted.data.slice(0, 2e4)}`));
}
__name(extract, "extract");

// chat.js
var clean2 = /* @__PURE__ */ __name((value) => String(value ?? "").replace(/\s+\n/g, "\n").trim().slice(0, 300), "clean");
async function whoAmI(authorization, env) {
  const headers = { apikey: env.SUPABASE_PUBLISHABLE_KEY, Authorization: authorization };
  const userRes = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, { headers });
  if (!userRes.ok) return null;
  const { id } = await userRes.json();
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(id)}&select=username,nickname,role`, { headers });
  const profile = res.ok ? (await res.json())[0] : null;
  return profile ? { id, name: profile.nickname ?? profile.username, admin: profile.role === "admin" } : null;
}
__name(whoAmI, "whoAmI");
async function chat(request, env, reply) {
  const me = await whoAmI(request.headers.get("Authorization") ?? "", env);
  if (!me) return reply({ error: "\uB2E4\uC2DC \uB85C\uADF8\uC778\uD574 \uC8FC\uC138\uC694." }, 401);
  const url = new URL(request.url);
  if (request.method === "GET") {
    const { results } = await env.DB.prepare("SELECT id, user_id, name, admin, text, created_at FROM chat ORDER BY id DESC LIMIT 100").all();
    return reply({ messages: results.reverse().map(({ user_id, ...m }) => ({ ...m, mine: user_id === me.id })) });
  }
  if (request.method === "POST") {
    const text = clean2((await request.json().catch(() => null))?.text);
    if (!text) return reply({ error: "\uB0B4\uC6A9\uC744 \uC368 \uC8FC\uC138\uC694." }, 400);
    const last = await env.DB.prepare("SELECT created_at FROM chat WHERE user_id = ?1 ORDER BY id DESC LIMIT 1").bind(me.id).first();
    if (last && Date.now() - Date.parse(last.created_at) < 1e3) return reply({ error: "\uC870\uAE08 \uCC9C\uCC9C\uD788 \uBCF4\uB0B4 \uC8FC\uC138\uC694." }, 429);
    await env.DB.prepare("INSERT INTO chat (user_id, name, admin, text, created_at) VALUES (?1, ?2, ?3, ?4, ?5)").bind(me.id, me.name, me.admin ? 1 : 0, text, (/* @__PURE__ */ new Date()).toISOString()).run();
    return reply({ ok: true });
  }
  if (request.method === "DELETE") {
    const id = Number(url.searchParams.get("id"));
    await env.DB.prepare("DELETE FROM chat WHERE id = ?1 AND (?2 = 1 OR user_id = ?3)").bind(id, me.admin ? 1 : 0, me.id).run();
    return reply({ ok: true });
  }
  return reply({ error: "\uC798\uBABB\uB41C \uC694\uCCAD\uC774\uC5D0\uC694." }, 405);
}
__name(chat, "chat");

// index.js
var ORIGINS = ["https://sion-dev404.github.io", "http://localhost:5173", "http://localhost:4173", "https://localhost"];
var MAX_BYTES = 8 * 1024 * 1024;
async function allowed(request, env, fn) {
  const authorization = request.headers.get("Authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) return false;
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, Authorization: authorization, "Content-Type": "application/json" },
    body: "{}"
  });
  return res.ok && await res.json() === true;
}
__name(allowed, "allowed");
var index_default = {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") ?? "";
    const headers = {
      "Access-Control-Allow-Origin": ORIGINS.includes(origin) ? origin : ORIGINS[0],
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Allow-Methods": "GET, PUT, POST, DELETE, OPTIONS",
      Vary: "Origin"
    };
    const reply = /* @__PURE__ */ __name((body, status = 200) => Response.json(body, { status, headers }), "reply");
    if (request.method === "OPTIONS") return new Response(null, { headers });
    if (new URL(request.url).pathname === "/chat") {
      if (!await allowed(request, env, "can_use")) return reply({ error: "\uBCFC \uC218 \uC788\uB294 \uAD8C\uD55C\uC774 \uC5C6\uC5B4\uC694." }, 403);
      return chat(request, env, reply);
    }
    if (new URL(request.url).pathname === "/timetable") {
      if (request.method === "GET") {
        if (!await allowed(request, env, "can_use")) return reply({ error: "\uBCFC \uC218 \uC788\uB294 \uAD8C\uD55C\uC774 \uC5C6\uC5B4\uC694." }, 403);
        const saved = await env.DB.prepare("SELECT rows, updated_at FROM timetable WHERE id = 1").first();
        return reply({ rows: saved ? JSON.parse(saved.rows) : [], updated_at: saved?.updated_at ?? null });
      }
      if (request.method !== "PUT") return reply({ error: "\uC798\uBABB\uB41C \uC694\uCCAD\uC774\uC5D0\uC694." }, 405);
      if (!await allowed(request, env, "is_admin")) return reply({ error: "\uAD00\uB9AC\uC790\uB9CC \uC4F8 \uC218 \uC788\uC5B4\uC694." }, 403);
      const body = await request.json().catch(() => null);
      if (!Array.isArray(body?.rows)) return reply({ error: "\uC2DC\uAC04\uD45C \uBAA8\uC591\uC774 \uC798\uBABB\uB410\uC5B4\uC694." }, 400);
      await env.DB.prepare("INSERT INTO timetable (id, rows, updated_at) VALUES (1, ?1, ?2) ON CONFLICT(id) DO UPDATE SET rows = ?1, updated_at = ?2").bind(JSON.stringify(cleanRows(body.rows)), (/* @__PURE__ */ new Date()).toISOString()).run();
      return reply({ ok: true });
    }
    if (request.method !== "POST") return reply({ error: "\uC798\uBABB\uB41C \uC694\uCCAD\uC774\uC5D0\uC694." }, 405);
    if (!await allowed(request, env, "is_admin")) return reply({ error: "\uAD00\uB9AC\uC790\uB9CC \uC4F8 \uC218 \uC788\uC5B4\uC694." }, 403);
    if (Number(request.headers.get("Content-Length") ?? 0) > MAX_BYTES * 1.5) return reply({ error: "\uD30C\uC77C\uC774 \uB108\uBB34 \uCEE4\uC694. 8MB \uC544\uB798\uB85C \uD574 \uC8FC\uC138\uC694." }, 413);
    try {
      const form = await request.formData();
      const file = form.get("file");
      if (!file || typeof file === "string") return reply({ error: "\uD30C\uC77C\uC744 \uACE8\uB77C \uC8FC\uC138\uC694." }, 400);
      if (file.size > MAX_BYTES) return reply({ error: "\uD30C\uC77C\uC774 \uB108\uBB34 \uCEE4\uC694. 8MB \uC544\uB798\uB85C \uD574 \uC8FC\uC138\uC694." }, 413);
      let input = { file, name: file.name };
      if (file.type.startsWith("image/")) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        let binary = "";
        for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
        input = { image: `data:${file.type};base64,${btoa(binary)}` };
      }
      return reply(await extract(env.AI, input));
    } catch (error) {
      console.error(error);
      return reply({ error: error.message || "AI\uAC00 \uC77D\uC9C0 \uBABB\uD588\uC5B4\uC694." }, 500);
    }
  }
};

// ../../AppData/Local/npm-cache/_npx/32026684e21afda6/node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;

// ../../AppData/Local/npm-cache/_npx/32026684e21afda6/node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    const body = JSON.stringify(error);
    const headers = {
      "Content-Type": "application/json",
      "MF-Experimental-Error-Stack": "true"
    };
    const encoded = encodeURIComponent(body);
    if (encoded.length <= 8192) {
      headers["MF-Experimental-Error-Stack-Payload"] = encoded;
    }
    return new Response(body, { status: 500, headers });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;

// .wrangler/tmp/bundle-ewwBVj/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = index_default;

// ../../AppData/Local/npm-cache/_npx/32026684e21afda6/node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");

// .wrangler/tmp/bundle-ewwBVj/middleware-loader.entry.ts
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  scheduledTime;
  cron;
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;
export {
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default as default
};
//# sourceMappingURL=index.js.map
