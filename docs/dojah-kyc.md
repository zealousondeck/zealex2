# Dojah KYC setup

Configure these values in the server environment only:

- `DOJAH_APP_ID`
- `DOJAH_SECRET_KEY`
- `DOJAH_WEBHOOK_SECRET`
- `DOJAH_BASE_URL` (defaults to `https://sandbox.dojah.io`; use `https://api.dojah.io` for production)
- `DOJAH_PUBLIC_KEY` (sent to the browser by the authenticated start-flow server function)
- `DOJAH_WIDGET_ID` (sent to the browser by the authenticated start-flow server function)

Subscribe the `kyc_widget` service to the deployed `/dojah-webhook` endpoint. The widget's `onSuccess` callback is not an approval signal; the signed webhook and the review queue determine KYC status.

## Sandbox checks

Use the following test values only in Dojah's sandbox:

- NIN: `70123456789`
- BVN: `22222222222`
- Phone: `09011111111`

Sandbox responses are mock data. Never use them to make a live trust decision.
