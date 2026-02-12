require("dotenv").config();
const cron = require("node-cron");
const fs = require("fs");
const express = require("express");
const  app = express();
const Store = require("./models/Store");
const port = 7000;
const axios = require("axios");
let FB_ACCOUNTS = [];
let GOOGLE_ACCOUNTS = [];

const mongoose = require("mongoose");
const { getTodaySpend } = require("./services/facebook.service");
const { sendSlackAlert } = require("./services/slack.service");
const { getTodayGoogleSpend } = require("./services/google.service")
console.log("Google fn:", typeof getTodayGoogleSpend);


const BASE_URL = process.env.API_BASE_URL;

const STORE_FILE = "./store/spend.json";
const MIN_DELTA = 5; // ₹5 threshold
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log("✅ MongoDB Connected"))
  .catch(err => console.error(err));
function getTodayDate() {
  return new Date().toISOString().slice(0, 10);
}

function getLastNDates(n = 2) {
  const dates = [];
  for (let i = 0; i < n; i++) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    dates.push(d.toISOString().slice(0, 10));
  }
  return dates;
}


async function loadGoogleAccounts() {
  try {
    const stores = await Store.find({
      isActive: true,
      googleCustomerId: { $exists: true, $ne: "" }
    }).lean();

    GOOGLE_ACCOUNTS = stores.map(store => ({
      customerId: store.googleCustomerId.replace(/-/g, ""),
      name: store.storeName || "Unknown Store"
    }));

    console.log("✅ Google accounts:", GOOGLE_ACCOUNTS.length);
  } catch (err) {
    console.error("❌ Google account load failed", err.message);
  }
}

async function initAccounts() {
  await Promise.all([
    loadGoogleAccounts()
  ]);
}

initAccounts();

function loadStore() {
  if (!fs.existsSync(STORE_FILE)) return {};
  return JSON.parse(fs.readFileSync(STORE_FILE));
}

function saveStore(data) {
  fs.writeFileSync(STORE_FILE, JSON.stringify(data, null, 2));
}

async function checkSpend() {
  if (!FB_ACCOUNTS.length) return;

  console.log("⏱ FB spend started");
  const store = loadStore();
  const today = getTodayDate();
  const validDates = getLastNDates(2); // 👈 sirf last 2 din

  await Promise.allSettled(
    FB_ACCOUNTS.map(async (acc) => {
      try {
        // 🟢 INIT ACCOUNT STORE
        if (!store[acc.adAccountId]) {
          store[acc.adAccountId] = {};
        }

        // 🧹 DELETE OLD DATES (older than 2 days)
        Object.keys(store[acc.adAccountId]).forEach(date => {
          if (!validDates.includes(date)) {
            delete store[acc.adAccountId][date];
          }
        });

        const prevSpend = store[acc.adAccountId][today] || 0;

        const currentSpend = await getTodaySpend(
          acc.adAccountId,
          acc.accessToken
        );

        console.log(
          `${acc.name} | Prev: ₹${prevSpend} | Current: ₹${currentSpend}`
        );

        // 🚨 SLACK ALERT (safe)
//         if (
//           prevSpend !== 0 &&
//           currentSpend >= prevSpend &&
//           currentSpend - prevSpend < MIN_DELTA
//         ) {
//           await sendSlackAlert(
// `🚨 Facebook Spend Alert (Last 15 Minutes)

// Client: ${acc.name}
// Ad Account: act_${acc.adAccountId}

// ⚠️ No / Very Low Spend detected

// Previous Spend: ₹${prevSpend}
// Current Spend: ₹${currentSpend}
// Difference: ₹${(currentSpend - prevSpend).toFixed(2)}

// Checked At: ${new Date().toLocaleString("en-IN", {
//   timeZone: "Asia/Kolkata",
//   hour12: false
// })}`
//           );
//         }

        // ✅ SAVE TODAY SPEND
        store[acc.adAccountId][today] = currentSpend;

      } catch (err) {
        const status = err.response?.status;

        if ([400, 401, 403].includes(status)) {
          console.warn(
            `⛔ FB Skipped ${acc.name} (act_${acc.adAccountId}) - ${status}`
          );
          return;
        }

        console.error(`❌ FB Error ${acc.name}`, err.message);
      }
    })
  );

  saveStore(store);
  console.log("✅ FB spend finished");
}


const GOOGLE_STORE_FILE = "./store/google-spend.json";

function loadGoogleStore() {
  if (!fs.existsSync(GOOGLE_STORE_FILE)) return {};
  return JSON.parse(fs.readFileSync(GOOGLE_STORE_FILE));
}

function saveGoogleStore(data) {
  fs.writeFileSync(GOOGLE_STORE_FILE, JSON.stringify(data, null, 2));
}
async function checkGoogleSpend() {
  if (!GOOGLE_ACCOUNTS.length) return;

  console.log("⏱ Google spend started");

  const store = loadGoogleStore(); // same as FB loadStore
  const today = getTodayDate();
  const validDates = getLastNDates(2); // 👈 sirf last 2 din

  await Promise.allSettled(
    GOOGLE_ACCOUNTS.map(async (acc) => {
      try {
        if (!acc.customerId) {
          console.warn(`⚠️ Skipping ${acc.name} - Google Customer ID missing`);
          return;
        }

        // 🟢 INIT CUSTOMER STORE
        if (!store[acc.customerId]) {
          store[acc.customerId] = {};
        }

        // 🧹 DELETE OLD DATES (older than 2 days)
        Object.keys(store[acc.customerId]).forEach(date => {
          if (!validDates.includes(date)) {
            delete store[acc.customerId][date];
          }
        });

        const prevSpend = store[acc.customerId][today] || 0;

        const currentSpend = await getTodayGoogleSpend({
          customerId: acc.customerId
        });

        console.log(
          `${acc.name} | Prev: ₹${prevSpend} | Current: ₹${currentSpend}`
        );

        // 🚨 GOOGLE SLACK ALERT (same logic as FB)
        if (
          prevSpend !== 0 &&
          currentSpend >= prevSpend &&
          currentSpend - prevSpend < MIN_DELTA
        ) {
          await sendSlackAlert(
        `🚨 Google Ads Spend Alert (Last 15 Minutes)
        
        Client: ${acc.name}
        Customer ID: ${acc.customerId}
        
        ⚠️ No / Very Low Spend detected
        
        Previous Spend: ₹${prevSpend}
        Current Spend: ₹${currentSpend}
        Difference: ₹${(currentSpend - prevSpend).toFixed(2)}
        
        Checked At: ${new Date().toLocaleString("en-IN", {
          timeZone: "Asia/Kolkata",
          hour12: false
        })}`
          );
          console.log(`${acc.name} - 🚨 Google Slack Alert sent`);
        }

        // ✅ SAVE TODAY SPEND
        store[acc.customerId][today] = currentSpend;

      } catch (err) {
        const status = err.response?.status;

        if ([400, 401, 403].includes(status)) {
          console.warn(
            `⛔ Google Skipped ${acc.name} (${acc.customerId}) - ${status}`
          );
          return;
        }

        console.error(`❌ Google Error ${acc.name}`, err.message);
      }
    })
  );

  saveGoogleStore(store);
  console.log("✅ Google spend finished");
}




// ⏰ Run every 1 minute

app.get("/", async (req, res) => {
  res.send("Testing Google Spend...");
})

cron.schedule("*/1 * * * *", async () => {
  console.log("⏱ Cron job started at", now());
})


let isCronRunning = false;
function now() {
  return new Date().toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour12: false
  });
}
cron.schedule("*/15 * * * *", async () => {
  const startTime = now();

  if (isCronRunning) {
    console.log(`⏭ cron skipped (${startTime}) - previous still running`);
    return;
  }

  isCronRunning = true;
  console.log(`⏱ cron started at ${startTime}`);

  try {
    await Promise.allSettled([
      checkGoogleSpend()
    ]);
  } catch (err) {
    console.error(`❌ cron error at ${now()}`, err);
  } finally {
    console.log(`✅ cron finished at ${now()}`);
    isCronRunning = false;
  }
});

app.listen(port, () => {
  console.log(`Server running on port ${port}`);
}
);

