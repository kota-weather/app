# Relay for official warnings

A small free program that passes MeteoAlarm's warnings on to Kota. Not running yet, and the app does not use it yet.

1. Create a free account at https://dash.cloudflare.com/sign-up. No payment card is needed for the free plan.
2. Open **Workers & Pages**, choose **Create**, then **Create Worker**. Name it `kota-warnings` and deploy the example.
3. Choose **Edit code**, replace everything with the contents of `worker.js`, and deploy.
4. The address looks like `https://kota-warnings.<your-name>.workers.dev`. The app needs this address.

The free plan allows 100,000 requests a day. The relay stores nothing about the people who use it and holds no keys. Pages other than Kota cannot use it from a browser. A program can pretend to be Kota, so somebody could use up the daily allowance; then the warnings are missing until the next day. If that ever happens, add a rate limit in Cloudflare.
