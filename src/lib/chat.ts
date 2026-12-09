import { faqs } from "@/lib/market-data";

export function getAnswer(question: string): string {
  const normalized = question.toLowerCase();

  if (/kyc|verify|verification|identity/.test(normalized)) {
    return "Complete your identity verification from the KYC page. Gift card selling requires approved KYC; you can check your verification status there.";
  }
  if (/crypto|bitcoin|ethereum|usdt|bnb|sol|ltc|doge/.test(normalized)) {
    return "Zealex supports BTC, ETH, USDT, BNB, SOL, LTC and DOGE. Choose the asset and network in the Crypto Exchange page to see the available trade options.";
  }
  if (/gift.?card|ecode|e-code/.test(normalized)) {
    return "To sell a gift card, get approved for KYC, choose a supported card, enter its details and upload the requested proof. You can track submissions in Exchange History.";
  }

  const matchingFaq = faqs.find((faq) => {
    const stopWords = new Set(["which", "what", "when", "where", "does", "your", "with", "from"]);
    const terms = faq.q
      .toLowerCase()
      .split(/\W+/)
      .filter((term) => term.length > 3 && !stopWords.has(term));
    return terms.some((term) => normalized.includes(term));
  });
  if (matchingFaq) return matchingFaq.a;

  if (/deposit|fund|paystack/.test(normalized)) {
    return "You can fund your wallet from the Deposit page. Your deposit history and payment status are shown there.";
  }
  if (/withdraw|cash.?out/.test(normalized)) {
    return "Open the Withdraw page to review the available payout methods and submit a withdrawal.";
  }
  return "I can help with gift cards, crypto, KYC, deposits, withdrawals and account troubleshooting. What would you like to know?";
}
