const { GoogleAdsApi } = require("google-ads-api");

const client = new GoogleAdsApi({
  client_id: process.env.GADS_CLIENT_ID,
  client_secret: process.env.GADS_CLIENT_SECRET,
  developer_token: process.env.GADS_DEVELOPER_TOKEN,
});

// ✅ SAME naming as Facebook
async function getTodayGoogleSpend({ customerId }) {
  if (!customerId) {
    throw new Error("customerId is required");
  }

  const today = new Date().toISOString().slice(0, 10);

  const customer = client.Customer({
    customer_id: customerId,        // ✅ FIXED
    login_customer_id: "6976590323", // MCC
    refresh_token: process.env.GADS_REFRESH_TOKEN
  });

  const query = `
    SELECT
      metrics.cost_micros
    FROM customer
    WHERE segments.date = '${today}'
  `;

  const rows = await customer.query(query);

  const totalMicros = rows.reduce(
    (sum, r) => sum + Number(r.metrics.cost_micros || 0),
    0
  );

  return totalMicros / 1e6;
}


module.exports = {
  getTodayGoogleSpend
};
