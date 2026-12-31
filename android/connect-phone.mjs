#!/usr/bin/env node
// Connects the phone to your Bosun account, with no login page or password.
// Makes a one-time code on this Mac and hands it to the Bosun app over USB.
//   node connect-phone.mjs          connect the phone
//   node connect-phone.mjs --check  only check that connecting would work
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const site = process.env.BOSUN_SITE ?? "https://bosun-horservex-holdings.vercel.app";
const project = process.env.BOSUN_PROJECT ?? join(dirname(fileURLToPath(import.meta.url)), "..");

function stop(message) {
  console.error(`Stopped: ${message}`);
  process.exit(1);
}

function loadSettings() {
  try {
    const lines = readFileSync(join(project, ".env.local"), "utf8").split("\n");
    return Object.fromEntries(
      lines
        .map((line) => line.match(/^\s*([A-Z_]+)=["']?(.*?)["']?\s*$/))
        .filter(Boolean)
        .map((m) => [m[1], m[2]])
    );
  } catch {
    stop(`couldn't read ${join(project, ".env.local")}.`);
  }
}

const settings = { ...loadSettings(), ...process.env };
const database = settings.NEXT_PUBLIC_SUPABASE_URL;
const key = settings.SUPABASE_SERVICE_ROLE_KEY;
if (!database || !key) stop("the Supabase settings are missing from .env.local.");

async function auth(path, body) {
  const res = await fetch(`${database}/auth/v1/admin/${path}`, {
    method: body ? "POST" : "GET",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) stop(`Supabase answered ${res.status}.`);
  return res.json();
}

function adb(...args) {
  return execFileSync("adb", args, { encoding: "utf8" });
}

// Only an existing, confirmed account: asking for a code for an unknown
// address would create a new, empty account.
async function findAccount() {
  const { users } = await auth("users?per_page=1000");
  const wanted = settings.BOSUN_PHONE_EMAIL?.toLowerCase();
  const matches = users.filter(
    (u) => u.email_confirmed_at && (!wanted || u.email?.toLowerCase() === wanted)
  );
  if (matches.length === 1) return matches[0];
  stop(
    wanted
      ? "no confirmed Bosun account uses BOSUN_PHONE_EMAIL."
      : `found ${matches.length} confirmed accounts. Add BOSUN_PHONE_EMAIL=<your email> to .env.local.`
  );
}

function findPhone() {
  const phones = adb("devices")
    .split("\n")
    .slice(1)
    .map((line) => line.trim().split(/\s+/))
    .filter(([id, state]) => state === "device")
    .map(([id]) => id)
    .filter((id) => process.env.BOSUN_TEST_EMULATOR === "1" || !id.startsWith("emulator-"));
  if (phones.length !== 1) stop(`connect exactly one phone (found ${phones.length}).`);
  return phones[0];
}

const page = await fetch(`${site}/auth/phone`, {
  redirect: "manual",
  signal: AbortSignal.timeout(20_000),
}).catch(() => stop("couldn't reach the hub."));
if (page.status !== 400) stop("the live hub can't connect phones yet. Merge the pull request first.");

const account = await findAccount();
console.log(`Bosun account: ${account.email}`);
if (process.argv.includes("--check")) process.exit(0);

const phone = findPhone();
const link = await auth("generate_link", { type: "magiclink", email: account.email });
const code = link.hashed_token;
if (link.id !== account.id || !/^[\w-]+$/.test(code ?? "")) stop("Supabase sent an unexpected reply.");

const started = adb(
  "-s", phone, "shell", "am", "start", "-n", "app.bosun.launcher/.ConnectActivity", "--es", "code", code
);
if (/error|exception/i.test(started)) stop("the phone has an older Bosun. Run update-phone.sh first.");

for (let i = 0; i < 20; i++) {
  await new Promise((done) => setTimeout(done, 1500));
  const now = await auth(`users/${account.id}`);
  if (now.last_sign_in_at !== account.last_sign_in_at) {
    console.log("Connected. The phone now opens straight into Bosun.");
    process.exit(0);
  }
}
stop("the phone didn't connect. Unlock it, check its internet, and run this again.");
