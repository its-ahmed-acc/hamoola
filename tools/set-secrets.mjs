/* set-secrets.mjs - creates the repository if it does not exist, stores the
 * signing keystore and its passwords as Actions secrets, and reports the URLs.
 * Secrets go in through the GitHub sealed-box API; nothing is printed but names.
 *
 *   GITHUB_TOKEN_FILE=/path/to/token node tools/set-secrets.mjs
 */
import { readFileSync } from "node:fs";
import nacl from "tweetnacl";

const OWNER = "its-ahmed-acc";
const REPO = "hamoola";
const tokenPath = process.env.GITHUB_TOKEN_FILE;
if (!tokenPath) {
  console.error("set GITHUB_TOKEN_FILE");
  process.exit(1);
}
const token = readFileSync(tokenPath, "utf8").trim();

const api = async (path, options = {}) => {
  const response = await fetch(`https://api.github.com${path}`, {
    ...options,
    headers: {
      authorization: `Bearer ${token}`,
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      "content-type": "application/json",
      ...(options.headers || {})
    }
  });
  const text = await response.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  return { status: response.status, body };
};

function keystoreProperties() {
  const text = readFileSync(new URL("../android/keystore/keystore.properties", import.meta.url), "utf8");
  const values = {};
  for (const line of text.split("\n")) {
    const at = line.indexOf("=");
    if (at > 0) values[line.slice(0, at).trim()] = line.slice(at + 1).trim();
  }
  return values;
}

async function ensureRepo() {
  const found = await api(`/repos/${OWNER}/${REPO}`);
  if (found.status === 200) {
    console.log(`repo exists: ${found.body.html_url}`);
    return found.body.html_url;
  }
  const created = await api("/user/repos", {
    method: "POST",
    body: JSON.stringify({
      name: REPO,
      private: false,
      description: "حمولة - سجل العربيات والتكعيبات (offline Android app)",
      has_issues: true,
      has_wiki: false
    })
  });
  if (created.status >= 300) {
    console.error("create repo failed", created.status, JSON.stringify(created.body).slice(0, 300));
    process.exit(1);
  }
  console.log(`repo created: ${created.body.html_url}`);
  return created.body.html_url;
}

async function putSecret(name, value) {
  const key = await api(`/repos/${OWNER}/${REPO}/actions/secrets/public-key`);
  if (key.status !== 200) {
    console.error("public key failed", key.status, JSON.stringify(key.body).slice(0, 200));
    process.exit(1);
  }
  const publicKey = nacl.util ? nacl.util.decodeBase64(key.body.key) : Buffer.from(key.body.key, "base64");
  const secret = Buffer.from(String(value), "utf8");
  const sealed = nacl.box.seal(secret, publicKey);
  const encrypted = Buffer.from(sealed).toString("base64");
  const result = await api(`/repos/${OWNER}/${REPO}/actions/secrets/${name}`, {
    method: "PUT",
    body: JSON.stringify({ encrypted_value: encrypted, key_id: key.body.key_id })
  });
  if (result.status >= 300) {
    console.error(`secret ${name} failed`, result.status, JSON.stringify(result.body).slice(0, 200));
    process.exit(1);
  }
  console.log(`secret stored: ${name}`);
}

const url = await ensureRepo();
const props = keystoreProperties();
const keystore = readFileSync(new URL("../android/keystore/hamoola-release.jks", import.meta.url));
await putSecret("HAMOOLA_KEYSTORE_B64", keystore.toString("base64"));
await putSecret("HAMOOLA_STORE_PASSWORD", props.storePassword);
await putSecret("HAMOOLA_KEY_ALIAS", props.alias || "hamoola");
await putSecret("HAMOOLA_KEY_PASSWORD", props.keyPassword || props.storePassword);
console.log(`done: ${url}`);
