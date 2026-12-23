export function getAnswer(question: string): string {
  const q = question.toLowerCase().trim();

  if (/contact|support|help|agent|human|whatsapp|email|phone|call|reach/.test(q)) {
    return "You can reach Zealex Support anytime via email at support@zealexexchange.com or call/WhatsApp us on +234 707 268 2435 for account-specific help.";
  }
  if (/hour|open|24\/7|time|operating|available|weekend/.test(q)) {
    return "Zealex Exchange operates 24/7 online — you can deposit, withdraw, and submit crypto or gift card trades any time of day, including weekends.";
  }
  if (/payout|how fast|long does|duration|speed|instant/.test(q)) {
    return "Deposits via Paystack credit your wallet instantly. Approved crypto and gift card payouts are typically processed within 5 to 15 minutes.";
  }
  if (/kyc|verify|verification|identity|nin|bvn|passport|didit/.test(q)) {
    return "You can complete automated identity verification in seconds on the Verification (KYC) page using a valid government ID and selfie to unlock full trading and withdrawal limits.";
  }
  if (/buy.*crypto|purchase.*crypto/.test(q)) {
    return "To buy crypto, fund your NGN wallet on the Deposit page, then go to Crypto Exchange → Buy Crypto, choose your coin & network, and enter your receiving wallet address.";
  }
  if (/crypto|bitcoin|btc|ethereum|eth|usdt|bnb|sol|ltc|doge/.test(q)) {
    return "Zealex supports buying and selling BTC, ETH, USDT (TRC20/ERC20), BNB, SOL, LTC, and DOGE at competitive live Naira rates.";
  }
  if (/gift.?card|amazon|apple|itunes|steam|google play|sephora|ecode/.test(q)) {
    return "You can trade 50+ gift card brands (including Amazon, Apple/iTunes, Steam, Google Play, and Sephora) on the Gift Cards page. Complete KYC first, upload clear card details, and track progress in History.";
  }
  if (/virtual.*card|dollar.*card|usd.*card/.test(q)) {
    return "You can create and fund a Virtual Dollar Card from Services → Virtual Dollar Card in your dashboard for international online payments.";
  }
  if (/bill|airtime|data|electricity|tv|esim/.test(q)) {
    return "You can pay utility bills, buy airtime/data, and purchase international travel eSIMs directly from Services in your Zealex dashboard.";
  }
  if (/deposit|fund|paystack|korapay|flutterwave/.test(q)) {
    return "Go to Deposit in your dashboard, enter your amount, and pay via Paystack (NGN) or multi-currency gateways to credit your Zealex wallet instantly.";
  }
  if (/withdraw|cash.?out|bank/.test(q)) {
    return "Open Withdraw in your dashboard, select or add your bank account, enter the amount, and confirm with your transaction PIN.";
  }
  if (/refer|referral|earn|bonus|commission/.test(q)) {
    return "Share your unique referral link from the Referrals page. Once your invited friend completes a qualifying trade, your referral bonus is credited automatically.";
  }
  if (/safe|secure|security|legit|trust|scam|registered/.test(q)) {
    return "Yes — Zealex Exchange (operated by JINFSON ENTERPRISE, RC 8786365) uses bank-grade encryption, automated KYC verification, and transaction PIN protection.";
  }
  if (/rate|price|how much/.test(q)) {
    return "You can view live crypto and gift card rates anytime on the Exchange page or use the Rate Calculator on the homepage before placing a trade.";
  }

  return "That question is beyond what I can check automatically here. Please contact Zealex Support at support@zealexexchange.com or +234 707 268 2435 and our team will assist you directly.";
}