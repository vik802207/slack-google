const axios = require("axios");

const FB_API_VERSION = "v19.0";

async function getTodaySpend(adAccountId, accessToken) {
  const today = new Date().toISOString().slice(0, 10);

  const url = `https://graph.facebook.com/${FB_API_VERSION}/act_${adAccountId}/insights`;

  const res = await axios.get(url, {
    params: {
      fields: "spend",
      "time_range[since]": today,
      "time_range[until]": today,
      access_token: accessToken
    }
  });
    console.log("Facebook Response:", res.data?.data?.[0]?.spend ||0);
  return Number(res.data?.data?.[0]?.spend || 0);
}

module.exports = { getTodaySpend };



