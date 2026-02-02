const axios = require("axios");

async function sendSlackAlert(message) {
  try {
    await axios.post(process.env.SLACK_WEBHOOK_URL, {
      text: message
    });
  } catch (err) {
    console.error("Slack Error:", err.message);
  }
}

module.exports = { sendSlackAlert };
