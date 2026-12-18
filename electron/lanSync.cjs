const http = require("http");
const os = require("os");
const crypto = require("crypto");

const IDLE_TIMEOUT_MS = 30 * 60 * 1000;
const MAX_BODY_BYTES = 8 * 1024 * 1024;
const MAX_PAIR_FAILURES = 5;
const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;
const HKDF_SALT = Buffer.from("lifelog-lan-sync-v1", "utf8");

let server = null;
let idleTimer = null;
let failedPairAttempts = 0;

let state = {
  running: false,
  lanIp: "127.0.0.1",
  port: 0,
  roomId: "",
  token: "",
  pubKeyB64: "",
  qrPayload: "",
  paired: false,
  peerName: null,
  startedAt: 0,
  lastActivityAt: 0,
};

let ecdh = null;
let sessionAuth = "";
let aesKey = null;
let latestOutgoingPayload = null;
let outgoingEnvelope = null;
let outgoingQueue = [];
let incomingQueue = [];

function detectLanIp() {
  const nets = os.networkInterfaces();
  const candidates = [];
  for (const name of Object.keys(nets)) {
    const entries = nets[name] || [];
    for (const net of entries) {
      if (!net || net.internal || net.family !== "IPv4") continue;
      if (net.address.startsWith("192.168.") || net.address.startsWith("10.") || net.address.startsWith("172.")) {
        candidates.unshift(net.address);
      } else {
        candidates.push(net.address);
      }
    }
  }
  return candidates[0] || "127.0.0.1";
}

function resetIdleTimer() {
  state.lastActivityAt = Date.now();
  if (idleTimer) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
  if (state.running) {
    idleTimer = setTimeout(() => {
      stopLanSync().catch(() => {});
    }, IDLE_TIMEOUT_MS);
    if (typeof idleTimer.unref === "function") idleTimer.unref();
  }
}

function safeEqualStr(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function encryptWithSessionKey(payload) {
  if (!aesKey) return null;
  const iv = crypto.randomBytes(12);
  const pt = Buffer.from(JSON.stringify(payload), "utf8");
  const cipher = crypto.createCipheriv("aes-256-gcm", aesKey, iv);
  const aad = Buffer.from(state.roomId || "", "utf8");
  cipher.setAAD(aad);
  const enc = Buffer.concat([cipher.update(pt), cipher.final()]);
  const tag = cipher.getAuthTag();
  const ct = Buffer.concat([enc, tag]);
  return {
    iv: iv.toString("base64"),
    ct: ct.toString("base64"),
  };
}

function decryptWithSessionKey(envelope) {
  if (!aesKey) throw new Error("LAN session key not established");
  if (!envelope || typeof envelope.iv !== "string" || typeof envelope.ct !== "string") {
    throw new Error("Invalid encrypted envelope");
  }
  const iv = Buffer.from(envelope.iv, "base64");
  if (iv.length !== 12) throw new Error("Invalid IV length");
  const combined = Buffer.from(envelope.ct, "base64");
  if (combined.length < 16) throw new Error("Malformed ciphertext");
  const ct = combined.subarray(0, combined.length - 16);
  const tag = combined.subarray(combined.length - 16);
  const decipher = crypto.createDecipheriv("aes-256-gcm", aesKey, iv);
  const aad = Buffer.from(state.roomId || "", "utf8");
  decipher.setAAD(aad);
  decipher.setAuthTag(tag);
  const pt = Buffer.concat([decipher.update(ct), decipher.final()]);
  return JSON.parse(pt.toString("utf8"));
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-LifeLog-Session, Authorization",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(Object.assign(new Error("Payload too large"), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8").trim();
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(Object.assign(new Error("Invalid JSON body"), { status: 400 }));
      }
    });
    req.on("error", reject);
  });
}

function isAuthorized(req) {
  const sessionHeader = String(req.headers["x-lifelog-session"] || "");
  if (sessionAuth && safeEqualStr(sessionHeader, sessionAuth)) return true;

  const authHeader = String(req.headers["authorization"] || "");
  if (authHeader.startsWith("Bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (safeEqualStr(bearer, state.token) || (sessionAuth && safeEqualStr(bearer, sessionAuth))) {
      return true;
    }
  }
  return false;
}

async function handleRequest(req, res) {
  resetIdleTimer();

  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, X-LifeLog-Session, Authorization",
    });
    res.end();
    return;
  }

  const urlPath = (req.url || "/").split("?")[0];

  if (req.method === "GET" && (urlPath === "/status" || urlPath === "/health")) {
    sendJson(res, 200, {
      ok: true,
      roomId: state.roomId,
      paired: state.paired,
      peerName: state.peerName,
    });
    return;
  }

  if (req.method === "POST" && urlPath === "/pair") {
    try {
      if (failedPairAttempts >= MAX_PAIR_FAILURES) {
        sendJson(res, 429, { error: "Too many invalid pairing attempts. Restart LAN sync server." });
        return;
      }

      const body = await readJsonBody(req);
      if (!safeEqualStr(String(body.token || ""), state.token)) {
        failedPairAttempts++;
        sendJson(res, 401, { error: "Invalid pairing token" });
        return;
      }

      if (!body.peerPubKeyB64 || typeof body.peerPubKeyB64 !== "string" || !ecdh) {
        sendJson(res, 400, { error: "Missing ECDH peer public key" });
        return;
      }

      const peerRaw = Buffer.from(body.peerPubKeyB64, "base64");
      const sharedSecret = ecdh.computeSecret(peerRaw);
      const derived = crypto.hkdfSync(
        "sha256",
        sharedSecret,
        HKDF_SALT,
        Buffer.from(state.roomId, "utf8"),
        32
      );
      aesKey = Buffer.from(derived);
      failedPairAttempts = 0;

      sessionAuth = crypto.randomBytes(24).toString("base64url");
      state.paired = true;
      state.peerName = body.deviceName ? String(body.deviceName).slice(0, 64) : "Paired Device";

      if (aesKey) {
        outgoingEnvelope = encryptWithSessionKey({
          ts: Date.now(),
          data: latestOutgoingPayload,
        });
      }

      sendJson(res, 200, {
        pubKeyB64: state.pubKeyB64,
        roomId: state.roomId,
        sessionAuth,
        deviceName: os.hostname() || "LifeLog Desktop",
      });
    } catch (err) {
      sendJson(res, err?.status || 400, { error: err?.message || "Pairing failed" });
    }
    return;
  }

  if (!isAuthorized(req)) {
    sendJson(res, 401, { error: "Unauthorized LAN sync request" });
    return;
  }

  if (req.method === "GET" && urlPath === "/sync") {
    const env =
      outgoingEnvelope ||
      (aesKey ? encryptWithSessionKey({ ts: Date.now(), data: latestOutgoingPayload }) : null);
    if (!env) {
      sendJson(res, 409, { error: "Session encryption key not derived yet" });
      return;
    }
    sendJson(res, 200, { envelope: env });
    return;
  }

  if (req.method === "POST" && urlPath === "/sync") {
    try {
      const body = await readJsonBody(req);
      if (!body || !body.envelope || !aesKey) {
        sendJson(res, 400, { error: "Encrypted envelope required" });
        return;
      }
      const decrypted = decryptWithSessionKey(body.envelope);
      if (
        decrypted &&
        typeof decrypted.ts === "number" &&
        Math.abs(Date.now() - decrypted.ts) > MAX_CLOCK_SKEW_MS
      ) {
        sendJson(res, 400, { error: "Stale or replayed sync packet" });
        return;
      }
      const item =
        decrypted &&
        typeof decrypted === "object" &&
        typeof decrypted.ts === "number" &&
        "data" in decrypted
          ? decrypted.data
          : decrypted;
      incomingQueue.push(item);
      sendJson(res, 200, { ok: true, receivedAt: Date.now() });
    } catch (err) {
      sendJson(res, err?.status || 400, { error: err?.message || "Sync decrypt failed" });
    }
    return;
  }

  if (req.method === "POST" && urlPath === "/push") {
    try {
      const body = await readJsonBody(req);
      if (!body || !body.envelope || !aesKey) {
        sendJson(res, 400, { error: "Encrypted envelope required" });
        return;
      }
      const decrypted = decryptWithSessionKey(body.envelope);
      if (
        decrypted &&
        typeof decrypted.ts === "number" &&
        Math.abs(Date.now() - decrypted.ts) > MAX_CLOCK_SKEW_MS
      ) {
        sendJson(res, 400, { error: "Stale or replayed sync packet" });
        return;
      }
      const item =
        decrypted &&
        typeof decrypted === "object" &&
        typeof decrypted.ts === "number" &&
        "data" in decrypted
          ? decrypted.data
          : decrypted;
      incomingQueue.push(item);
      sendJson(res, 200, { ok: true, queued: incomingQueue.length });
    } catch (err) {
      sendJson(res, err?.status || 400, { error: err?.message || "Push failed" });
    }
    return;
  }

  if (req.method === "GET" && urlPath === "/pull") {
    const items = outgoingQueue.splice(0, outgoingQueue.length);
    sendJson(res, 200, {
      ok: true,
      items,
      envelope: outgoingEnvelope,
    });
    return;
  }

  sendJson(res, 404, { error: "Not found" });
}

function getLanStatus() {
  return { ...state };
}

function startLanSync() {
  if (server && state.running) {
    resetIdleTimer();
    return Promise.resolve(getLanStatus());
  }

  return new Promise((resolve, reject) => {
    ecdh = crypto.createECDH("prime256v1");
    ecdh.generateKeys();

    const roomId = crypto.randomBytes(6).toString("hex");
    const token = String(crypto.randomInt(100000, 1000000));
    const pubKeyB64 = ecdh.getPublicKey("base64");
    const lanIp = detectLanIp();

    sessionAuth = "";
    aesKey = null;
    failedPairAttempts = 0;
    outgoingEnvelope = null;
    outgoingQueue = [];
    incomingQueue = [];

    server = http.createServer((req, res) => {
      handleRequest(req, res).catch((err) => {
        if (!res.headersSent) sendJson(res, 500, { error: err?.message || "Internal server error" });
      });
    });

    server.once("error", (err) => {
      server = null;
      state.running = false;
      reject(err);
    });

    server.listen(0, "0.0.0.0", () => {
      const addr = server.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      const qrPayload = `lifelog-lan://${lanIp}:${port}?room=${roomId}&token=${token}&pk=${encodeURIComponent(pubKeyB64)}`;
      const now = Date.now();
      state = {
        running: true,
        lanIp,
        port,
        roomId,
        token,
        pubKeyB64,
        qrPayload,
        paired: false,
        peerName: null,
        startedAt: now,
        lastActivityAt: now,
      };
      resetIdleTimer();
      resolve(getLanStatus());
    });
  });
}

function stopLanSync() {
  if (idleTimer) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
  const active = server;
  server = null;
  ecdh = null;
  sessionAuth = "";
  aesKey = null;
  outgoingEnvelope = null;
  outgoingQueue = [];
  incomingQueue = [];
  latestOutgoingPayload = null;
  state = {
    ...state,
    running: false,
    port: 0,
    paired: false,
    peerName: null,
    qrPayload: "",
  };

  if (!active) return Promise.resolve({ running: false });
  return new Promise((resolve) => {
    try {
      active.close(() => resolve({ running: false }));
    } catch {
      resolve({ running: false });
    }
  });
}

function pushDelta(payload) {
  resetIdleTimer();
  latestOutgoingPayload = payload;
  const updatedAt = Date.now();
  if (aesKey) {
    outgoingEnvelope = encryptWithSessionKey({ ts: updatedAt, data: payload });
    outgoingQueue.push(outgoingEnvelope);
  } else {
    outgoingQueue.push({ ts: updatedAt, data: payload });
  }
  return { ok: true, updatedAt };
}

function pullIncoming() {
  resetIdleTimer();
  const items = incomingQueue.splice(0, incomingQueue.length);
  return items;
}

module.exports = {
  startLanSync,
  stopLanSync,
  getLanStatus,
  getLanSyncStatus: getLanStatus,
  pushDelta,
  pushLanDelta: pushDelta,
  pullIncoming,
  pullLanIncoming: pullIncoming,
};
