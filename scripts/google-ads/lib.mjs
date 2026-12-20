// Minimal Google Ads REST client. No dependencies. Credentials come from the environment only.
const need = ["GOOGLE_ADS_DEVELOPER_TOKEN", "GOOGLE_ADS_CLIENT_ID", "GOOGLE_ADS_CLIENT_SECRET", "GOOGLE_ADS_REFRESH_TOKEN", "GOOGLE_ADS_CUSTOMER_ID"];
export const API_VERSION = process.env.GOOGLE_ADS_API_VERSION || "v21"; // check the current version in Google's docs

export function env() {
  const missing = need.filter((k) => !process.env[k]);
  if (missing.length) throw new Error(`Missing environment variables: ${missing.join(", ")} (see scripts/google-ads/README.md)`);
  return {
    customerId: process.env.GOOGLE_ADS_CUSTOMER_ID.replace(/-/g, ""),
    loginCustomerId: (process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID || "").replace(/-/g, ""),
  };
}

async function token() {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_ADS_CLIENT_ID, client_secret: process.env.GOOGLE_ADS_CLIENT_SECRET,
      refresh_token: process.env.GOOGLE_ADS_REFRESH_TOKEN, grant_type: "refresh_token",
    }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`OAuth failed: ${JSON.stringify(j)}`);
  return j.access_token;
}

export async function call(path, body) {
  const { customerId, loginCustomerId } = env();
  const headers = {
    authorization: `Bearer ${await token()}`,
    "developer-token": process.env.GOOGLE_ADS_DEVELOPER_TOKEN,
    "content-type": "application/json",
  };
  if (loginCustomerId) headers["login-customer-id"] = loginCustomerId;
  const r = await fetch(`https://googleads.googleapis.com/${API_VERSION}/customers/${customerId}/${path}`, { method: "POST", headers, body: JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) throw new Error(`Google Ads API ${r.status}: ${JSON.stringify(j)}`);
  return j;
}
